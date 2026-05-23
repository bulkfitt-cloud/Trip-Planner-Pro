// Admin-only routes. Access is restricted by the ADMIN_EMAILS env var
// (comma-separated). Both checks (is-admin probe and the user listing)
// re-verify the caller's email against the allowlist server-side; the
// frontend gate is cosmetic only.
import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import pool from "../lib/db";
import { logger } from "../lib/logger";

const router: Router = Router();

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

async function getRequesterEmail(req: any): Promise<string | null> {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) return null;
  try {
    const user = await clerkClient.users.getUser(userId);
    return (
      user.primaryEmailAddress?.emailAddress?.toLowerCase() ??
      user.emailAddresses?.[0]?.emailAddress?.toLowerCase() ??
      null
    );
  } catch (err) {
    logger.warn({ err, userId }, "getRequesterEmail: Clerk lookup failed");
    return null;
  }
}

async function requireAdmin(req: any, res: any, next: any) {
  const allowed = adminEmails();
  if (allowed.length === 0) {
    return res.status(503).json({
      error: "Admin not configured",
      reason: "no_admin_emails",
    });
  }
  const email = await getRequesterEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  if (!allowed.includes(email)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  req.adminEmail = email;
  next();
}

/**
 * Lightweight probe used by the frontend to decide whether to show the
 * admin nav link. Never returns 403 — just `{ isAdmin: false }`.
 */
router.get("/me/is-admin", async (req: any, res) => {
  const allowed = adminEmails();
  if (allowed.length === 0) {
    res.json({ isAdmin: false, configured: false });
    return;
  }
  const email = await getRequesterEmail(req);
  res.json({
    isAdmin: email ? allowed.includes(email) : false,
    configured: true,
  });
});

/**
 * List all signed-in users with their premium + export status.
 * Paginated to keep responses bounded; defaults to 100 most recent.
 */
router.get("/admin/users", requireAdmin, async (req: any, res) => {
  try {
    const limit = Math.min(
      500,
      Math.max(1, parseInt(String(req.query.limit ?? "100"), 10) || 100),
    );
    const offset = Math.max(
      0,
      parseInt(String(req.query.offset ?? "0"), 10) || 0,
    );

    const [{ rows }, totals] = await Promise.all([
      pool.query(
        `SELECT id, email, name, is_premium, free_export_used_at,
                stripe_customer_id, premium_granted_at,
                created_at, last_seen_at
           FROM users
          ORDER BY created_at DESC
          LIMIT $1 OFFSET $2`,
        [limit, offset],
      ),
      pool.query<{
        total: string;
        premium: string;
        free_export_used: string;
      }>(
        `SELECT COUNT(*)::text AS total,
                COUNT(*) FILTER (WHERE is_premium)::text AS premium,
                COUNT(*) FILTER (WHERE free_export_used_at IS NOT NULL)::text
                  AS free_export_used
           FROM users`,
      ),
    ]);

    const t = totals.rows[0];
    res.json({
      users: rows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        isPremium: u.is_premium,
        freeExportUsedAt: u.free_export_used_at,
        stripeCustomerId: u.stripe_customer_id,
        premiumGrantedAt: u.premium_granted_at,
        createdAt: u.created_at,
        lastSeenAt: u.last_seen_at,
      })),
      totals: {
        total: Number(t.total),
        premium: Number(t.premium),
        freeExportUsed: Number(t.free_export_used),
      },
      limit,
      offset,
    });
  } catch (err) {
    logger.error({ err }, "Failed to list users");
    res.status(500).json({ error: "Failed to list users" });
  }
});

export default router;
