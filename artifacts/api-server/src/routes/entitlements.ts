import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import type Stripe from "stripe";
import pool from "../lib/db";
import { logger } from "../lib/logger";
import { getUncachableStripeClient } from "../lib/stripeClient";
import { syncUserFromClerk } from "../lib/userSync";
import { isAllowlistedEmail } from "../lib/premiumAccess";

const LIFETIME_LOOKUP_KEY = "mytravelpal_premium_lifetime";
const MONTHLY_LOOKUP_KEY = "mytravelpal_premium_monthly";
const LIFETIME_AMOUNT_CENTS = 1900; // $19 one-time
const MONTHLY_AMOUNT_CENTS = 499; // $4.99 / month
const PRODUCT_NAME = "MyTravelPal Premium";

/** Free users may complete this many trip calculations before being paywalled. */
const FREE_CALCULATIONS_LIMIT = 4;

type BillingPlan = "monthly" | "lifetime";

function appBaseUrl(req: any): string {
  const domains = process.env.REPLIT_DOMAINS?.split(",").filter(Boolean) ?? [];
  if (domains[0]) return `https://${domains[0]}`;
  if (process.env.REPLIT_DEV_DOMAIN) return `https://${process.env.REPLIT_DEV_DOMAIN}`;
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
  // Await so the user's email is populated before we evaluate the premium
  // allowlist below (syncUserFromClerk only hits Clerk when email is missing).
  await syncUserFromClerk(userId);
}

export type Entitlements = {
  isPremium: boolean;
  /**
   * Grandfathered users predate the free-tier tightening — they keep saved
   * trips, the savings tracker, and other previously-free features even
   * without an active premium subscription.
   */
  isGrandfathered: boolean;
  /** Convenience: isPremium OR isGrandfathered. */
  hasFullAccess: boolean;
  freeExportUsed: boolean;
  freeExportUsedAt: string | null;
  exportsAllowed: boolean;
  /** How many trip calculations a free user has completed so far. */
  freeCalculationsUsed: number;
  /** Free-tier ceiling for completed trip calculations. */
  freeCalculationsLimit: number;
  /** Whether the user may run another trip calculation right now. */
  calculationsAllowed: boolean;
  plan: BillingPlan | null;
  premiumStatus: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  premiumGrantedAt: string | null;
  hasStripeCustomer: boolean;
};

async function loadEntitlements(userId: string): Promise<Entitlements> {
  await ensureUser(userId);
  const { rows } = await pool.query<{
    email: string | null;
    is_premium: boolean;
    grandfathered: boolean;
    free_export_used_at: Date | null;
    premium_plan: string | null;
    premium_status: string | null;
    current_period_end: Date | null;
    cancel_at_period_end: boolean | null;
    premium_granted_at: Date | null;
    stripe_customer_id: string | null;
    free_calculations_used: number | null;
  }>(
    `SELECT email, is_premium, grandfathered, free_export_used_at, premium_plan,
            premium_status, current_period_end, cancel_at_period_end,
            premium_granted_at, stripe_customer_id, free_calculations_used
       FROM users
      WHERE id = $1`,
    [userId],
  );
  const row = rows[0];
  const allowlisted = isAllowlistedEmail(row?.email);
  const isPremium = !!row?.is_premium || allowlisted;
  const isGrandfathered = !!row?.grandfathered;
  const freeExportUsedAt = row?.free_export_used_at ?? null;
  const freeExportUsed = freeExportUsedAt !== null;
  const hasFullAccess = isPremium || isGrandfathered;
  const freeCalculationsUsed = row?.free_calculations_used ?? 0;
  const plan =
    row?.premium_plan === "monthly" || row?.premium_plan === "lifetime"
      ? (row.premium_plan as BillingPlan)
      : null;
  return {
    isPremium,
    isGrandfathered,
    hasFullAccess,
    freeExportUsed,
    freeExportUsedAt: freeExportUsedAt
      ? new Date(freeExportUsedAt).toISOString()
      : null,
    exportsAllowed: isPremium || !freeExportUsed,
    freeCalculationsUsed,
    freeCalculationsLimit: FREE_CALCULATIONS_LIMIT,
    calculationsAllowed:
      hasFullAccess || freeCalculationsUsed < FREE_CALCULATIONS_LIMIT,
    plan,
    premiumStatus: row?.premium_status ?? null,
    currentPeriodEnd: row?.current_period_end
      ? new Date(row.current_period_end).toISOString()
      : null,
    cancelAtPeriodEnd: !!row?.cancel_at_period_end,
    premiumGrantedAt: row?.premium_granted_at
      ? new Date(row.premium_granted_at).toISOString()
      : null,
    hasStripeCustomer: !!row?.stripe_customer_id,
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

router.post("/me/record-export", requireAuth, async (req: any, res) => {
  try {
    // Premium (incl. allowlisted emails) get unlimited exports — never burn
    // the free-export slot for them. loadEntitlements ensures the user row.
    const pre = await loadEntitlements(req.userId);
    if (pre.isPremium) {
      res.json(pre);
      return;
    }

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

router.post("/me/record-calculation", requireAuth, async (req: any, res) => {
  try {
    // Premium / grandfathered users have unlimited calculations and must never
    // burn the free counter. loadEntitlements also ensures the user row exists.
    const pre = await loadEntitlements(req.userId);
    if (pre.hasFullAccess) {
      res.json(pre);
      return;
    }

    // Atomically claim one calculation slot. The guard ensures we never exceed
    // the free limit even under concurrent requests.
    const claim = await pool.query(
      `UPDATE users
          SET free_calculations_used = free_calculations_used + 1,
              updated_at = NOW()
        WHERE id = $1
          AND is_premium = FALSE
          AND free_calculations_used < $2
        RETURNING free_calculations_used`,
      [req.userId, FREE_CALCULATIONS_LIMIT],
    );

    if (claim.rowCount === 0) {
      // No slot claimed. Re-read entitlements: if the user gained full access
      // between the pre-read and the update (e.g. allowlisted / upgraded), treat
      // it as a no-op success rather than a spurious paywall. Otherwise they're
      // genuinely at the limit — the 5th attempt is paywalled.
      const ent = await loadEntitlements(req.userId);
      if (ent.hasFullAccess) {
        res.json(ent);
        return;
      }
      res.status(403).json({ error: "Free calculation limit reached", ...ent });
      return;
    }

    res.json(await loadEntitlements(req.userId));
  } catch (err) {
    logger.error({ err }, "Failed to record calculation");
    res.status(500).json({ error: "Failed to record calculation" });
  }
});

/**
 * Resolves the Stripe price for the given plan via lookup_key.
 * If missing, creates a Product + Price with the lookup_key set so it
 * sticks for next time. This keeps the Stripe account self-bootstrapping.
 */
async function getOrCreatePrice(
  stripe: Stripe,
  plan: BillingPlan,
): Promise<Stripe.Price> {
  const lookupKey =
    plan === "lifetime" ? LIFETIME_LOOKUP_KEY : MONTHLY_LOOKUP_KEY;

  const existing = await stripe.prices.list({
    lookup_keys: [lookupKey],
    active: true,
    limit: 1,
    expand: ["data.product"],
  });
  if (existing.data[0]) return existing.data[0];

  // Reuse product if any active one matches our name, otherwise create it.
  let productId: string | undefined;
  const products = await stripe.products.search({
    query: `active:'true' AND name:'${PRODUCT_NAME}'`,
    limit: 1,
  });
  productId = products.data[0]?.id;
  if (!productId) {
    const product = await stripe.products.create({
      name: PRODUCT_NAME,
      description:
        "Unlimited Travel Blueprints, saved trips, live savings tracking, and couple/group planning.",
    });
    productId = product.id;
  }

  const created = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount:
      plan === "lifetime" ? LIFETIME_AMOUNT_CENTS : MONTHLY_AMOUNT_CENTS,
    lookup_key: lookupKey,
    nickname:
      plan === "lifetime" ? "Lifetime Founding" : "Monthly Founding",
    ...(plan === "monthly"
      ? { recurring: { interval: "month" as const } }
      : {}),
  });
  logger.info(
    { plan, priceId: created.id, lookupKey },
    "Created Stripe price",
  );
  return created;
}

async function getUserBillingRow(userId: string) {
  const { rows } = await pool.query<{
    is_premium: boolean;
    stripe_customer_id: string | null;
  }>(`SELECT is_premium, stripe_customer_id FROM users WHERE id = $1`, [
    userId,
  ]);
  return rows[0] ?? null;
}

/**
 * Creates a Stripe Checkout Session. Body: { plan: "monthly" | "lifetime" }.
 * Lifetime users are blocked (already premium). Monthly subscribers who are
 * already active are also blocked — sent to billing portal instead.
 */
router.post("/checkout", requireAuth, async (req: any, res) => {
  try {
    await ensureUser(req.userId);

    const planRaw = (req.body?.plan ?? "lifetime") as string;
    const plan: BillingPlan =
      planRaw === "monthly" ? "monthly" : "lifetime";

    const userRow = await getUserBillingRow(req.userId);

    // Lifetime is terminal — block any further checkout once granted.
    // Monthly subscribers can still upgrade *to* lifetime (their subscription
    // is cancelled by the webhook on lifetime grant) but can't start a second
    // monthly subscription.
    if (userRow?.is_premium) {
      const { rows } = await pool.query<{ premium_plan: string | null }>(
        `SELECT premium_plan FROM users WHERE id = $1`,
        [req.userId],
      );
      const currentPlan = rows[0]?.premium_plan;
      if (currentPlan === "lifetime") {
        res
          .status(409)
          .json({ error: "Already premium (lifetime)", reason: "already_lifetime" });
        return;
      }
      if (currentPlan === "monthly" && plan === "monthly") {
        res.status(409).json({
          error: "Already subscribed",
          reason: "already_subscribed",
        });
        return;
      }
      // monthly user buying lifetime — allowed; falls through to checkout.
    }

    const stripe = await getUncachableStripeClient();
    const price = await getOrCreatePrice(stripe, plan);

    // Email/name from Clerk for receipt + new-customer fallback.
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
    const successUrl = `${baseUrl}/upgrade-success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${baseUrl}/?premium=cancelled`;

    // Reuse our stored Stripe customer if we have one (so portal access works
    // across sessions). Otherwise let Stripe create one from customer_email.
    const customerParams: Partial<Stripe.Checkout.SessionCreateParams> =
      userRow?.stripe_customer_id
        ? { customer: userRow.stripe_customer_id }
        : { customer_email: customerEmail };

    let session: Stripe.Checkout.Session;
    if (plan === "monthly") {
      session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: price.id, quantity: 1 }],
        client_reference_id: req.userId,
        metadata: { userId: req.userId, plan },
        subscription_data: { metadata: { userId: req.userId, plan } },
        success_url: successUrl,
        cancel_url: cancelUrl,
        allow_promotion_codes: true,
        ...customerParams,
      });
    } else {
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [{ price: price.id, quantity: 1 }],
        client_reference_id: req.userId,
        metadata: { userId: req.userId, plan },
        payment_intent_data: { metadata: { userId: req.userId, plan } },
        // Ensure a customer record exists so the billing portal works later
        // (Stripe doesn't create one for payment-mode by default).
        ...(userRow?.stripe_customer_id
          ? { customer: userRow.stripe_customer_id }
          : {
              customer_email: customerEmail,
              customer_creation: "always",
            }),
        success_url: successUrl,
        cancel_url: cancelUrl,
        allow_promotion_codes: true,
      });
    }

    if (!session.url) {
      res.status(500).json({ error: "Stripe did not return a checkout URL" });
      return;
    }
    res.json({ url: session.url });
  } catch (err: any) {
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

/**
 * Creates a Stripe Customer Portal session for self-service billing
 * management (update card, cancel subscription, view invoices).
 */
router.post("/billing/portal", requireAuth, async (req: any, res) => {
  try {
    await ensureUser(req.userId);
    const userRow = await getUserBillingRow(req.userId);

    if (!userRow?.stripe_customer_id) {
      res.status(404).json({
        error: "No billing account on file",
        reason: "no_customer",
      });
      return;
    }

    const stripe = await getUncachableStripeClient();
    const baseUrl = appBaseUrl(req);
    const session = await stripe.billingPortal.sessions.create({
      customer: userRow.stripe_customer_id,
      return_url: `${baseUrl}/billing`,
    });

    if (!session.url) {
      res.status(500).json({ error: "Stripe did not return a portal URL" });
      return;
    }
    res.json({ url: session.url });
  } catch (err: any) {
    const msg = String(err?.message ?? "");
    if (msg.includes("connection not found") || msg.includes("X-Replit-Token")) {
      res.status(503).json({
        error: "Billing portal not available",
        reason: "stripe_not_configured",
      });
      return;
    }
    // Stripe portal isn't configured in the dashboard yet.
    if (msg.includes("No configuration provided") || msg.includes("billing portal")) {
      logger.warn({ err }, "Stripe billing portal not configured in dashboard");
      res.status(503).json({
        error: "Billing portal not configured",
        reason: "portal_not_configured",
      });
      return;
    }
    logger.error({ err }, "Failed to create billing portal session");
    res.status(500).json({ error: "Failed to open billing portal" });
  }
});

export default router;
