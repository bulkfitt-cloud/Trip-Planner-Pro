// Group expense splitter — premium-only endpoints.
//
// Stores travelers and shared expenses per saved trip. Each expense carries
// a snapshot of who-owes-what so later changes to the traveler list don't
// silently rewrite past math.
import { Router } from "express";
import { getAuth } from "@clerk/express";
import { randomUUID } from "node:crypto";
import pool from "../lib/db";
import { hasFullAccessFromRow } from "../lib/premiumAccess";
import { syncUserFromClerk } from "../lib/userSync";
import { logger } from "../lib/logger";

const router: Router = Router();

function requireAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  const userId = auth?.sessionClaims?.userId || auth?.userId;
  if (!userId) return res.status(401).json({ error: "Unauthorized" });
  req.userId = userId;
  next();
}

async function loadOwnedPremiumTrip(
  userId: string,
  tripId: string,
): Promise<
  | { ok: true }
  | { ok: false; status: number; body: any }
> {
  // Ensure the users row exists and the email is populated (e.g. allowlisted
  // users on their very first request) before the premium check reads it.
  await syncUserFromClerk(userId);
  const u = await pool.query<{
    is_premium: boolean;
    grandfathered: boolean;
    email: string | null;
  }>(
    `SELECT is_premium, grandfathered, email FROM users WHERE id = $1`,
    [userId],
  );
  const hasFullAccess = hasFullAccessFromRow(u.rows[0]);
  if (!hasFullAccess) {
    return {
      ok: false,
      status: 403,
      body: {
        error: "Group expense splitting is a Premium feature.",
        code: "premium_required",
      },
    };
  }
  const t = await pool.query<{ id: string }>(
    `SELECT id FROM saved_trips WHERE id = $1 AND user_id = $2`,
    [tripId, userId],
  );
  if (t.rows.length === 0) {
    return { ok: false, status: 404, body: { error: "Trip not found" } };
  }
  return { ok: true };
}

const TRAVELER_PALETTE = [
  "#3A7A78",
  "#C16E5A",
  "#C9943A",
  "#8C6A8C",
  "#4A8070",
  "#A06050",
  "#5B7BB7",
  "#B86A82",
];

type TravelerRow = {
  id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: Date;
};

type ExpenseRow = {
  id: string;
  description: string;
  category: string | null;
  amount: string | number;
  paid_by: string;
  split_mode: "even" | "manual";
  shares: Record<string, number | string> | null;
  created_at: Date;
};

function shapeTraveler(r: TravelerRow) {
  return {
    id: r.id,
    name: r.name,
    color: r.color,
    sortOrder: r.sort_order,
    createdAt: r.created_at.toISOString(),
  };
}

function shapeExpense(r: ExpenseRow) {
  const shares: Record<string, number> = {};
  if (r.shares && typeof r.shares === "object") {
    for (const [k, v] of Object.entries(r.shares)) {
      const n = Number(v);
      if (Number.isFinite(n)) shares[k] = n;
    }
  }
  return {
    id: r.id,
    description: r.description,
    category: r.category,
    amount: Number(r.amount),
    paidBy: r.paid_by,
    splitMode: r.split_mode,
    shares,
    createdAt: r.created_at.toISOString(),
  };
}

async function loadState(tripId: string) {
  const t = await pool.query<TravelerRow>(
    `SELECT id, name, color, sort_order, created_at
       FROM trip_travelers
      WHERE trip_id = $1
      ORDER BY sort_order ASC, created_at ASC`,
    [tripId],
  );
  const e = await pool.query<ExpenseRow>(
    `SELECT id, description, category, amount, paid_by, split_mode, shares, created_at
       FROM trip_split_expenses
      WHERE trip_id = $1
      ORDER BY created_at DESC`,
    [tripId],
  );
  return {
    travelers: t.rows.map(shapeTraveler),
    expenses: e.rows.map(shapeExpense),
  };
}

function parseAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/* -------- Traveler endpoints -------- */

router.get(
  "/saved-trips/:id/split",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to load split state");
      res.status(500).json({ error: "Failed to load split" });
    }
  },
);

router.post(
  "/saved-trips/:id/split/travelers",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const name =
        typeof req.body?.name === "string" && req.body.name.trim()
          ? req.body.name.trim().slice(0, 60)
          : null;
      if (!name) {
        res.status(400).json({ error: "name is required" });
        return;
      }
      const countRow = await pool.query<{ n: string }>(
        `SELECT COUNT(*)::text AS n FROM trip_travelers WHERE trip_id = $1`,
        [req.params.id],
      );
      const count = Number(countRow.rows[0]?.n ?? 0);
      if (count >= 12) {
        res.status(400).json({
          error: "Limit of 12 travelers per trip reached.",
          code: "traveler_limit",
        });
        return;
      }
      const color =
        typeof req.body?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(req.body.color)
          ? req.body.color
          : TRAVELER_PALETTE[count % TRAVELER_PALETTE.length];
      await pool.query(
        `INSERT INTO trip_travelers (id, trip_id, user_id, name, color, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), req.params.id, req.userId, name, color, count],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to add traveler");
      res.status(500).json({ error: "Failed to add traveler" });
    }
  },
);

router.put(
  "/saved-trips/:id/split/travelers/:tid",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const name =
        typeof req.body?.name === "string" && req.body.name.trim()
          ? req.body.name.trim().slice(0, 60)
          : null;
      const color =
        typeof req.body?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(req.body.color)
          ? req.body.color
          : null;
      if (name === null && color === null) {
        res.status(400).json({ error: "Nothing to update" });
        return;
      }
      const r = await pool.query(
        `UPDATE trip_travelers
            SET name = COALESCE($3, name),
                color = COALESCE($4, color)
          WHERE id = $1 AND trip_id = $2
          RETURNING id`,
        [req.params.tid, req.params.id, name, color],
      );
      if (r.rows.length === 0) {
        res.status(404).json({ error: "Traveler not found" });
        return;
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to update traveler");
      res.status(500).json({ error: "Failed to update traveler" });
    }
  },
);

router.delete(
  "/saved-trips/:id/split/travelers/:tid",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      // Block delete if the traveler is referenced by any expense (paid_by
      // or shares). Keeps history consistent.
      const used = await pool.query<{ n: string }>(
        `SELECT COUNT(*)::text AS n
           FROM trip_split_expenses
          WHERE trip_id = $1
            AND (paid_by = $2 OR shares ? $2)`,
        [req.params.id, req.params.tid],
      );
      if (Number(used.rows[0]?.n ?? 0) > 0) {
        res.status(400).json({
          error: "Remove or reassign this traveler's expenses first.",
          code: "traveler_in_use",
        });
        return;
      }
      const r = await pool.query(
        `DELETE FROM trip_travelers
           WHERE id = $1 AND trip_id = $2
           RETURNING id`,
        [req.params.tid, req.params.id],
      );
      if (r.rows.length === 0) {
        res.status(404).json({ error: "Traveler not found" });
        return;
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to delete traveler");
      res.status(500).json({ error: "Failed to delete traveler" });
    }
  },
);

/* -------- Expense endpoints -------- */

type ParsedExpense = {
  description: string;
  category: string | null;
  amount: number;
  paidBy: string;
  splitMode: "even" | "manual";
  shares: Record<string, number>;
};

async function buildExpenseFromBody(
  tripId: string,
  body: any,
): Promise<{ ok: true; value: ParsedExpense } | { ok: false; error: string }> {
  const description =
    typeof body?.description === "string" && body.description.trim()
      ? body.description.trim().slice(0, 120)
      : null;
  if (!description) return { ok: false, error: "description is required" };

  const amount = parseAmount(body?.amount);
  if (amount === null || amount <= 0) {
    return { ok: false, error: "amount must be a positive number" };
  }
  const amt = round2(amount);
  const paidBy = typeof body?.paidBy === "string" ? body.paidBy : "";
  const splitMode: "even" | "manual" =
    body?.splitMode === "manual" ? "manual" : "even";
  const category =
    typeof body?.category === "string" && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : null;

  // Verify all referenced traveler ids belong to this trip.
  const trav = await pool.query<{ id: string }>(
    `SELECT id FROM trip_travelers WHERE trip_id = $1`,
    [tripId],
  );
  const validIds = new Set(trav.rows.map((r) => r.id));
  if (!validIds.has(paidBy)) {
    return { ok: false, error: "paidBy must reference a trip traveler" };
  }

  let shares: Record<string, number> = {};
  if (splitMode === "manual") {
    const raw = body?.shares;
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "shares object required for manual split" };
    }
    let sum = 0;
    for (const [tid, v] of Object.entries(raw)) {
      if (!validIds.has(tid)) {
        return { ok: false, error: "share references unknown traveler" };
      }
      const n = parseAmount(v);
      if (n === null || n < 0) {
        return { ok: false, error: "shares must be non-negative numbers" };
      }
      const r = round2(n);
      if (r > 0) {
        shares[tid] = r;
        sum += r;
      }
    }
    if (Object.keys(shares).length === 0) {
      return { ok: false, error: "at least one share must be > 0" };
    }
    if (Math.abs(round2(sum) - amt) > 0.01) {
      return {
        ok: false,
        error: `shares must sum to ${amt.toFixed(2)} (got ${sum.toFixed(2)})`,
      };
    }
  } else {
    // even split — body may include `splitWith` (array of traveler ids).
    // Default: split among ALL current travelers. Always dedupe so duplicate
    // ids from a buggy/crafted client can't poison the share snapshot.
    const includedRaw = Array.isArray(body?.splitWith)
      ? Array.from(
          new Set(
            body.splitWith.filter(
              (v: unknown) => typeof v === "string" && validIds.has(v),
            ),
          ),
        )
      : Array.from(validIds);
    if (includedRaw.length === 0) {
      return { ok: false, error: "no travelers to split with" };
    }
    // Distribute as evenly as possible, putting any rounding remainder on
    // the last included traveler so shares sum exactly to amount.
    const per = round2(amt / includedRaw.length);
    let allocated = 0;
    includedRaw.forEach((tid: string, i: number) => {
      const isLast = i === includedRaw.length - 1;
      const share = isLast ? round2(amt - allocated) : per;
      allocated += share;
      shares[tid] = share;
    });
  }

  // Belt-and-suspenders: refuse to persist a snapshot whose shares don't
  // reconcile to the expense amount. Catches future regressions in either
  // branch (manual or even).
  const sharesSum = round2(
    Object.values(shares).reduce((s, n) => s + n, 0),
  );
  if (Math.abs(sharesSum - amt) > 0.01) {
    return {
      ok: false,
      error: `internal: shares (${sharesSum.toFixed(2)}) don't reconcile to amount (${amt.toFixed(2)})`,
    };
  }

  return {
    ok: true,
    value: { description, category, amount: amt, paidBy, splitMode, shares },
  };
}

router.post(
  "/saved-trips/:id/split/expenses",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const parsed = await buildExpenseFromBody(req.params.id, req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const v = parsed.value;
      await pool.query(
        `INSERT INTO trip_split_expenses
           (id, trip_id, user_id, description, category, amount, paid_by, split_mode, shares)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
        [
          randomUUID(),
          req.params.id,
          req.userId,
          v.description,
          v.category,
          v.amount.toFixed(2),
          v.paidBy,
          v.splitMode,
          JSON.stringify(v.shares),
        ],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to add split expense");
      res.status(500).json({ error: "Failed to add expense" });
    }
  },
);

router.put(
  "/saved-trips/:id/split/expenses/:eid",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const exists = await pool.query<{ id: string }>(
        `SELECT id FROM trip_split_expenses WHERE id = $1 AND trip_id = $2`,
        [req.params.eid, req.params.id],
      );
      if (exists.rows.length === 0) {
        res.status(404).json({ error: "Expense not found" });
        return;
      }
      const parsed = await buildExpenseFromBody(req.params.id, req.body);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const v = parsed.value;
      await pool.query(
        `UPDATE trip_split_expenses
            SET description = $3,
                category = $4,
                amount = $5,
                paid_by = $6,
                split_mode = $7,
                shares = $8::jsonb
          WHERE id = $1 AND trip_id = $2`,
        [
          req.params.eid,
          req.params.id,
          v.description,
          v.category,
          v.amount.toFixed(2),
          v.paidBy,
          v.splitMode,
          JSON.stringify(v.shares),
        ],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to update split expense");
      res.status(500).json({ error: "Failed to update expense" });
    }
  },
);

router.delete(
  "/saved-trips/:id/split/expenses/:eid",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const r = await pool.query(
        `DELETE FROM trip_split_expenses
           WHERE id = $1 AND trip_id = $2
           RETURNING id`,
        [req.params.eid, req.params.id],
      );
      if (r.rows.length === 0) {
        res.status(404).json({ error: "Expense not found" });
        return;
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to delete split expense");
      res.status(500).json({ error: "Failed to delete expense" });
    }
  },
);

export default router;
