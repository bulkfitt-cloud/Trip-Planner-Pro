// In-Trip Expense Tracker — premium-only endpoints.
//
// Lets a user manually log spending while traveling so they can see how much
// of their trip budget is left. Strictly manual logging — no banking, no
// account linking, no deposit language anywhere.
import { Router } from "express";
import { getAuth } from "@clerk/express";
import { randomUUID } from "node:crypto";
import pool from "../lib/db";
import { hasFullAccessFromRow } from "../lib/premiumAccess";
import { syncUserFromClerk } from "../lib/userSync";
import { logger } from "../lib/logger";

const router: Router = Router();

const VALID_CATEGORIES = new Set([
  "food",
  "transportation",
  "activities",
  "shopping",
  "miscellaneous",
]);

function requireAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  const userId = auth?.sessionClaims?.userId || auth?.userId;
  if (!userId) return res.status(401).json({ error: "Unauthorized" });
  req.userId = userId;
  next();
}

/** Full-access check + trip ownership in a single query. */
async function gateTrip(
  userId: string,
  tripId: string,
): Promise<{ ok: true } | { ok: false; status: number; body: any }> {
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
        error: "Trip expense tracking is a Premium feature.",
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

function parseAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

type ExpenseRow = {
  id: string;
  amount: string | number;
  category: string;
  note: string | null;
  spent_on: Date;
  created_at: Date;
};

function shapeExpense(r: ExpenseRow) {
  return {
    id: r.id,
    amount: Number(r.amount),
    category: r.category,
    note: r.note,
    // Date-only: emit YYYY-MM-DD so the client doesn't time-zone shift it.
    spentOn:
      r.spent_on instanceof Date
        ? r.spent_on.toISOString().slice(0, 10)
        : String(r.spent_on).slice(0, 10),
    createdAt: r.created_at.toISOString(),
  };
}

async function loadState(tripId: string) {
  const settings = await pool.query<{ expense_tracking_enabled: boolean }>(
    `SELECT expense_tracking_enabled FROM saved_trips WHERE id = $1`,
    [tripId],
  );
  const list = await pool.query<ExpenseRow>(
    `SELECT id, amount, category, note, spent_on, created_at
       FROM trip_expenses WHERE trip_id = $1
       ORDER BY spent_on DESC, created_at DESC
       LIMIT 200`,
    [tripId],
  );
  return {
    enabled: settings.rows[0]?.expense_tracking_enabled === true,
    expenses: list.rows.map(shapeExpense),
  };
}

/** GET — current toggle + recent expenses. */
router.get(
  "/saved-trips/:id/expenses",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await gateTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to load trip expenses");
      res.status(500).json({ error: "Failed to load expenses" });
    }
  },
);

/** PATCH — toggle expense tracking on/off for this trip. */
router.patch(
  "/saved-trips/:id/expenses/settings",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await gateTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const enabled = req.body?.enabled;
      if (typeof enabled !== "boolean") {
        res.status(400).json({ error: "enabled must be boolean" });
        return;
      }
      await pool.query(
        `UPDATE saved_trips SET expense_tracking_enabled = $2, updated_at = NOW()
          WHERE id = $1`,
        [req.params.id, enabled],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to toggle expense tracking");
      res.status(500).json({ error: "Failed to update settings" });
    }
  },
);

/** POST — log a new expense. */
router.post(
  "/saved-trips/:id/expenses",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await gateTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const amount = parseAmount(req.body?.amount);
      if (amount === null || amount <= 0) {
        res.status(400).json({ error: "amount must be a positive number" });
        return;
      }
      const rawCategory =
        typeof req.body?.category === "string"
          ? req.body.category.trim().toLowerCase()
          : "";
      const category = VALID_CATEGORIES.has(rawCategory)
        ? rawCategory
        : "miscellaneous";
      const note =
        typeof req.body?.note === "string" && req.body.note.trim()
          ? req.body.note.trim().slice(0, 280)
          : null;
      // spent_on: YYYY-MM-DD. If provided, must be a real calendar date
      // (reject "2026-02-31" etc. with a 400 instead of letting Postgres
      // throw a 500). If omitted, default to *today in the server's local
      // calendar* — never via toISOString(), which would silently shift the
      // day for users west of UTC.
      const rawDate =
        typeof req.body?.spentOn === "string" ? req.body.spentOn.trim() : "";
      let spentOn: string;
      if (rawDate) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate);
        if (!m) {
          res.status(400).json({ error: "spentOn must be YYYY-MM-DD" });
          return;
        }
        const y = Number(m[1]);
        const mo = Number(m[2]);
        const d = Number(m[3]);
        const probe = new Date(y, mo - 1, d);
        if (
          probe.getFullYear() !== y ||
          probe.getMonth() !== mo - 1 ||
          probe.getDate() !== d
        ) {
          res.status(400).json({ error: "spentOn is not a valid calendar date" });
          return;
        }
        spentOn = rawDate;
      } else {
        const d = new Date();
        const mo = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        spentOn = `${d.getFullYear()}-${mo}-${day}`;
      }

      await pool.query(
        `INSERT INTO trip_expenses (id, trip_id, user_id, amount, category, note, spent_on)
         VALUES ($1, $2, $3, $4::numeric, $5, $6, $7::date)`,
        [
          randomUUID(),
          req.params.id,
          req.userId,
          amount.toFixed(2),
          category,
          note,
          spentOn,
        ],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to log trip expense");
      res.status(500).json({ error: "Failed to log expense" });
    }
  },
);

/** DELETE — remove an expense entry. */
router.delete(
  "/saved-trips/:id/expenses/:expenseId",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await gateTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      await pool.query(
        `DELETE FROM trip_expenses WHERE id = $1 AND trip_id = $2 AND user_id = $3`,
        [req.params.expenseId, req.params.id, req.userId],
      );
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to delete trip expense");
      res.status(500).json({ error: "Failed to delete expense" });
    }
  },
);

export default router;
