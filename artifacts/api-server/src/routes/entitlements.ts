import { Router } from "express";
import { getAuth } from "@clerk/express";
import pool from "../lib/db";
import { logger } from "../lib/logger";

const router: Router = Router();

function requireAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  const userId = auth?.sessionClaims?.userId || auth?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  req.userId = userId;
  next();
}

async function ensureUser(userId: string) {
  await pool.query(
    `INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`,
    [userId],
  );
}

export type Entitlements = {
  isPremium: boolean;
  freeExportUsed: boolean;
  freeExportUsedAt: string | null;
  exportsAllowed: boolean;
};

async function loadEntitlements(userId: string): Promise<Entitlements> {
  await ensureUser(userId);
  const { rows } = await pool.query<{
    is_premium: boolean;
    free_export_used_at: Date | null;
  }>(
    `SELECT is_premium, free_export_used_at FROM users WHERE id = $1`,
    [userId],
  );
  const row = rows[0];
  const isPremium = !!row?.is_premium;
  const freeExportUsedAt = row?.free_export_used_at ?? null;
  const freeExportUsed = freeExportUsedAt !== null;
  return {
    isPremium,
    freeExportUsed,
    freeExportUsedAt: freeExportUsedAt
      ? new Date(freeExportUsedAt).toISOString()
      : null,
    exportsAllowed: isPremium || !freeExportUsed,
  };
}

router.get("/me/entitlements", requireAuth, async (req: any, res) => {
  try {
    const ent = await loadEntitlements(req.userId);
    res.json(ent);
  } catch (err) {
    logger.error({ err }, "Failed to load entitlements");
    res.status(500).json({ error: "Failed to load entitlements" });
  }
});

/**
 * Records that the user has consumed their one free PDF export.
 * - Premium users: no-op, returns current entitlements.
 * - Free users who haven't used their export: marks used (atomic).
 * - Free users who already used: returns 403 with current entitlements.
 *
 * The client only calls this AFTER a successful PDF generation so failed
 * exports don't burn the free quota.
 */
router.post("/me/record-export", requireAuth, async (req: any, res) => {
  try {
    await ensureUser(req.userId);
    const { rows } = await pool.query<{
      is_premium: boolean;
      free_export_used_at: Date | null;
    }>(`SELECT is_premium, free_export_used_at FROM users WHERE id = $1`, [
      req.userId,
    ]);
    const row = rows[0];
    if (row?.is_premium) {
      res.json(await loadEntitlements(req.userId));
      return;
    }
    if (row?.free_export_used_at) {
      const ent = await loadEntitlements(req.userId);
      res.status(403).json({ error: "Free export already used", ...ent });
      return;
    }
    await pool.query(
      `UPDATE users
         SET free_export_used_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND free_export_used_at IS NULL`,
      [req.userId],
    );
    res.json(await loadEntitlements(req.userId));
  } catch (err) {
    logger.error({ err }, "Failed to record export");
    res.status(500).json({ error: "Failed to record export" });
  }
});

/**
 * Placeholder checkout endpoint. Returns 503 until Stripe is wired up.
 * Frontend treats 503 as "coming soon" and shows the waitlist UI.
 */
router.post("/checkout", requireAuth, async (_req, res) => {
  res.status(503).json({
    error: "Checkout not yet available",
    reason: "stripe_not_configured",
  });
});

export default router;
