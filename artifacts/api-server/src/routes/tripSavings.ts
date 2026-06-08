// Live Savings Tracker — premium-only endpoints.
//
// Persists per-trip savings progress and contribution targets so the
// frontend can render live pacing/progress without computing it from
// volatile state. All routes are scoped to the authenticated user and
// require an active premium entitlement.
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

/** Premium check + trip ownership in a single query. */
async function loadOwnedPremiumTrip(
  userId: string,
  tripId: string,
): Promise<
  | { ok: true; isPremium: true }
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
        error: "Live savings tracking is a Premium feature.",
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
  return { ok: true, isPremium: true };
}

function parseAmount(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

type SavingsRow = {
  trip_id: string;
  current_amount: string | number;
  monthly_contribution: string | number;
  target_amount: string | number | null;
  started_at: Date;
  updated_at: Date;
};

type EntryRow = {
  id: string;
  amount: string | number;
  note: string | null;
  created_at: Date;
};

function shapeState(row: SavingsRow | null, entries: EntryRow[]) {
  return {
    currentAmount: row ? Number(row.current_amount) : 0,
    monthlyContribution: row ? Number(row.monthly_contribution) : 0,
    targetAmount: row?.target_amount != null ? Number(row.target_amount) : null,
    startedAt: row ? row.started_at.toISOString() : null,
    updatedAt: row ? row.updated_at.toISOString() : null,
    entries: entries.map((e) => ({
      id: e.id,
      amount: Number(e.amount),
      note: e.note,
      createdAt: e.created_at.toISOString(),
    })),
  };
}

async function loadState(tripId: string) {
  const s = await pool.query<SavingsRow>(
    `SELECT trip_id, current_amount, monthly_contribution, target_amount,
            started_at, updated_at
       FROM trip_savings WHERE trip_id = $1`,
    [tripId],
  );
  const e = await pool.query<EntryRow>(
    `SELECT id, amount, note, created_at
       FROM trip_savings_entries
      WHERE trip_id = $1
      ORDER BY created_at DESC
      LIMIT 25`,
    [tripId],
  );
  return shapeState(s.rows[0] ?? null, e.rows);
}

/** GET — current savings state + recent entries. */
router.get(
  "/saved-trips/:id/savings",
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
      logger.error({ err }, "Failed to load trip savings");
      res.status(500).json({ error: "Failed to load savings" });
    }
  },
);

/** PUT — update plan-level settings (monthly contribution, target, optional set-current). */
router.put(
  "/saved-trips/:id/savings",
  requireAuth,
  async (req: any, res) => {
    try {
      const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
      if (!gate.ok) {
        res.status(gate.status).json(gate.body);
        return;
      }
      const monthly = parseAmount(req.body?.monthlyContribution);
      const target = parseAmount(req.body?.targetAmount);
      const setCurrent = parseAmount(req.body?.currentAmount); // optional direct override
      if (
        monthly === null &&
        target === null &&
        setCurrent === null
      ) {
        res.status(400).json({ error: "Nothing to update" });
        return;
      }
      const clampedMonthly =
        monthly !== null ? Math.max(0, monthly) : null;
      const clampedTarget = target !== null ? Math.max(0, target) : null;
      const clampedCurrent =
        setCurrent !== null ? Math.max(0, setCurrent) : null;

      await pool.query(
        `INSERT INTO trip_savings (
            trip_id, user_id, current_amount, monthly_contribution, target_amount, started_at, updated_at
          )
          VALUES (
            $1, $2,
            COALESCE($5, 0),
            COALESCE($3, 0),
            $4,
            NOW(), NOW()
          )
          ON CONFLICT (trip_id) DO UPDATE
            SET monthly_contribution = COALESCE($3, trip_savings.monthly_contribution),
                target_amount        = COALESCE($4, trip_savings.target_amount),
                current_amount       = COALESCE($5, trip_savings.current_amount),
                updated_at = NOW()`,
        [
          req.params.id,
          req.userId,
          clampedMonthly,
          clampedTarget,
          clampedCurrent,
        ],
      );

      // If we directly set current, log a synthetic entry so history reflects it.
      if (clampedCurrent !== null) {
        await pool.query(
          `INSERT INTO trip_savings_entries (id, trip_id, user_id, amount, note)
           VALUES ($1, $2, $3, 0, 'Balance adjusted to ' || $4::text)`,
          [randomUUID(), req.params.id, req.userId, clampedCurrent.toFixed(2)],
        );
      }
      res.json(await loadState(req.params.id));
    } catch (err) {
      logger.error({ err }, "Failed to update trip savings");
      res.status(500).json({ error: "Failed to update savings" });
    }
  },
);

/**
 * POST — record a savings entry (positive deposit or negative withdrawal).
 * Atomically applies the delta to current_amount and writes a history row.
 */
router.post(
  "/saved-trips/:id/savings/entries",
  requireAuth,
  async (req: any, res) => {
    const gate = await loadOwnedPremiumTrip(req.userId, req.params.id);
    if (!gate.ok) {
      res.status(gate.status).json(gate.body);
      return;
    }
    const amount = parseAmount(req.body?.amount);
    if (amount === null || amount === 0) {
      res.status(400).json({ error: "amount must be a non-zero number" });
      return;
    }
    const note =
      typeof req.body?.note === "string" && req.body.note.trim()
        ? req.body.note.trim().slice(0, 280)
        : null;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Ensure row exists and lock it so the read+write is atomic.
      await client.query(
        `INSERT INTO trip_savings (trip_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (trip_id) DO NOTHING`,
        [req.params.id, req.userId],
      );
      const lockRes = await client.query<{ current_amount: string }>(
        `SELECT current_amount FROM trip_savings
          WHERE trip_id = $1 FOR UPDATE`,
        [req.params.id],
      );
      const prev = Number(lockRes.rows[0]?.current_amount ?? 0);
      // Clamp result at zero (no negative balance) and compute the actual
      // applied delta so history matches what really moved.
      const next = Math.max(0, prev + amount);
      const appliedDelta = next - prev;
      if (appliedDelta === 0) {
        await client.query("ROLLBACK");
        res.status(400).json({
          error: "Balance is already at $0 — nothing to withdraw.",
          code: "no_change",
        });
        return;
      }
      await client.query(
        `UPDATE trip_savings
            SET current_amount = $2::numeric,
                updated_at = NOW()
          WHERE trip_id = $1`,
        [req.params.id, next.toFixed(2)],
      );
      await client.query(
        `INSERT INTO trip_savings_entries (id, trip_id, user_id, amount, note)
         VALUES ($1, $2, $3, $4::numeric, $5)`,
        [
          randomUUID(),
          req.params.id,
          req.userId,
          appliedDelta.toFixed(2),
          note,
        ],
      );
      await client.query("COMMIT");
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch {
        /* ignore */
      }
      logger.error({ err }, "Failed to record savings entry");
      res.status(500).json({ error: "Failed to record entry" });
      return;
    } finally {
      client.release();
    }
    res.json(await loadState(req.params.id));
  },
);

export default router;
