import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import pool from "../lib/db";
import { logger } from "../lib/logger";
import { getUncachableStripeClient } from "../lib/stripeClient";
import { syncUserFromClerk } from "../lib/userSync";

const PRICE_LOOKUP_KEY = "mytravelpal_premium_lifetime";

function appBaseUrl(req: any): string {
  // Prefer the Replit external domain so Stripe can redirect back through HTTPS.
  const domains = process.env.REPLIT_DOMAINS?.split(",").filter(Boolean) ?? [];
  if (domains[0]) return `https://${domains[0]}`;
  if (process.env.REPLIT_DEV_DOMAIN) return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  // Last-resort fallback (e.g. local dev): build from request headers.
  const proto = (req.headers["x-forwarded-proto"] as string) ?? req.protocol ?? "https";
  const host = (req.headers["x-forwarded-host"] as string) ?? req.headers.host;
  return `${proto}://${host}`;
}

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
  // Fire-and-forget Clerk sync so we capture email/name + bump last_seen_at.
  void syncUserFromClerk(userId);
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

    // Premium users: no-op, no quota consumed.
    const { rows: pre } = await pool.query<{ is_premium: boolean }>(
      `SELECT is_premium FROM users WHERE id = $1`,
      [req.userId],
    );
    if (pre[0]?.is_premium) {
      res.json(await loadEntitlements(req.userId));
      return;
    }

    // Atomic single-statement claim: only the first concurrent request wins.
    // Loser gets 0 rows back → 403.
    const claim = await pool.query(
      `UPDATE users
          SET free_export_used_at = NOW(), updated_at = NOW()
        WHERE id = $1
          AND is_premium = FALSE
          AND free_export_used_at IS NULL
        RETURNING free_export_used_at`,
      [req.userId],
    );

    if (claim.rowCount === 0) {
      const ent = await loadEntitlements(req.userId);
      res.status(403).json({ error: "Free export already used", ...ent });
      return;
    }

    res.json(await loadEntitlements(req.userId));
  } catch (err) {
    logger.error({ err }, "Failed to record export");
    res.status(500).json({ error: "Failed to record export" });
  }
});

/**
 * Creates a Stripe Checkout Session for the "MyTravelPal Premium" $19
 * one-time purchase. Returns 503 with `stripe_not_configured` if Stripe
 * isn't reachable or the seeded price is missing — the frontend treats
 * this as "coming soon" and shows the waitlist UI.
 */
router.post("/checkout", requireAuth, async (req: any, res) => {
  try {
    await ensureUser(req.userId);

    // Already premium → bounce them straight to dashboard.
    const { rows: existing } = await pool.query<{ is_premium: boolean }>(
      `SELECT is_premium FROM users WHERE id = $1`,
      [req.userId],
    );
    if (existing[0]?.is_premium) {
      res.status(409).json({ error: "Already premium" });
      return;
    }

    const stripe = await getUncachableStripeClient();

    // Resolve the lifetime-access price via lookup_key (set by seed script).
    const prices = await stripe.prices.list({
      lookup_keys: [PRICE_LOOKUP_KEY],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    if (!price) {
      logger.error(
        { lookupKey: PRICE_LOOKUP_KEY },
        "Stripe price not found — run seed-products",
      );
      res.status(503).json({
        error: "Checkout not yet available",
        reason: "stripe_not_configured",
      });
      return;
    }

    // Pull user's email/name from Clerk for the receipt + customer record.
    let customerEmail: string | undefined;
    try {
      const user = await clerkClient.users.getUser(req.userId);
      customerEmail =
        user.primaryEmailAddress?.emailAddress ??
        user.emailAddresses?.[0]?.emailAddress;
    } catch (err) {
      logger.warn({ err }, "Could not fetch Clerk user for checkout");
    }

    const baseUrl = appBaseUrl(req);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price: price.id, quantity: 1 }],
      customer_email: customerEmail,
      client_reference_id: req.userId,
      metadata: { userId: req.userId },
      payment_intent_data: {
        metadata: { userId: req.userId },
      },
      success_url: `${baseUrl}/?premium=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?premium=cancelled`,
      allow_promotion_codes: true,
    });

    if (!session.url) {
      res.status(500).json({ error: "Stripe did not return a checkout URL" });
      return;
    }
    res.json({ url: session.url });
  } catch (err: any) {
    // Connector unreachable / missing → treat as not-configured.
    const msg = String(err?.message ?? "");
    if (msg.includes("connection not found") || msg.includes("X-Replit-Token")) {
      logger.warn({ err }, "Stripe not configured");
      res.status(503).json({
        error: "Checkout not yet available",
        reason: "stripe_not_configured",
      });
      return;
    }
    logger.error({ err }, "Failed to create checkout session");
    res.status(500).json({ error: "Failed to start checkout" });
  }
});

export default router;
