// Stripe webhook handler. Mounted BEFORE express.json() so req.body is a
// raw Buffer. stripe-replit-sync verifies the signature and updates the
// `stripe` schema; we additionally hook entitlement-relevant events to
// keep our users table in sync.
import express, { type Request, type Response } from "express";
import { logger } from "../lib/logger";
import { getStripeSync, getUncachableStripeClient } from "../lib/stripeClient";
import pool from "../lib/db";

export const webhookPath = "/api/stripe/webhook";

function tsFromUnix(seconds: unknown): Date | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000);
}

function pickCustomerId(obj: any): string | null {
  const c = obj?.customer;
  if (!c) return null;
  return typeof c === "string" ? c : (c?.id ?? null);
}

function pickUserId(obj: any): string | null {
  return (
    obj?.metadata?.userId ??
    obj?.client_reference_id ??
    null
  );
}

async function findUserIdForCustomer(
  customerId: string | null,
): Promise<string | null> {
  if (!customerId) return null;
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE stripe_customer_id = $1 LIMIT 1`,
    [customerId],
  );
  return rows[0]?.id ?? null;
}

export const webhookHandler = [
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) {
      res.status(400).json({ error: "Missing stripe-signature" });
      return;
    }
    const sig = Array.isArray(signature) ? signature[0] : signature;

    try {
      const stripeSync = await getStripeSync();
      const result = await stripeSync.processWebhook(req.body as Buffer, sig);
      const event = result?.event ?? result;
      const type = event?.type as string | undefined;
      const obj = event?.data?.object ?? {};

      switch (type) {
        case "checkout.session.completed": {
          const customerId = pickCustomerId(obj);
          // Resolve userId from metadata first, then fall back to looking up
          // the customer in our DB (in case metadata was lost).
          const userId =
            pickUserId(obj) ?? (await findUserIdForCustomer(customerId));
          const plan =
            obj?.metadata?.plan === "monthly"
              ? "monthly"
              : obj?.mode === "subscription"
                ? "monthly"
                : "lifetime";
          const subscriptionId =
            typeof obj?.subscription === "string"
              ? obj.subscription
              : (obj?.subscription?.id ?? null);
          const paymentStatus: string = obj?.payment_status ?? "unpaid";

          if (!userId) {
            logger.warn(
              { sessionId: obj?.id, customerId },
              "checkout.session.completed without resolvable userId",
            );
            break;
          }

          // Only grant entitlement once the session is actually paid.
          // For async payment methods Stripe may emit `completed` before funds
          // settle — `payment_status` will be `unpaid` or `no_payment_required`
          // in those cases; the corresponding `checkout.session.async_payment_succeeded`
          // event (re-emits as `completed` with status `paid`) or subscription
          // event will reconcile state.
          if (paymentStatus !== "paid" && paymentStatus !== "no_payment_required") {
            logger.info(
              { userId, sessionId: obj?.id, paymentStatus },
              "checkout.session.completed not yet paid — deferring grant",
            );
            // Still persist the customer id so subscription/portal flows work later.
            if (customerId) {
              await pool.query(
                `UPDATE users SET stripe_customer_id = COALESCE(stripe_customer_id, $2), updated_at = NOW() WHERE id = $1`,
                [userId, customerId],
              );
            }
            break;
          }

          // If a monthly subscriber is buying lifetime, cancel the active
          // subscription so they don't keep getting billed monthly.
          let supersededSubscriptionId: string | null = null;
          if (plan === "lifetime") {
            const { rows } = await pool.query<{ stripe_subscription_id: string | null }>(
              `SELECT stripe_subscription_id FROM users WHERE id = $1`,
              [userId],
            );
            const oldSub = rows[0]?.stripe_subscription_id;
            if (oldSub) {
              try {
                const stripe = await getUncachableStripeClient();
                await stripe.subscriptions.cancel(oldSub);
                supersededSubscriptionId = oldSub;
                logger.info(
                  { userId, oldSub },
                  "Cancelled monthly subscription on lifetime upgrade",
                );
              } catch (err) {
                logger.warn(
                  { err, userId, oldSub },
                  "Failed to cancel prior subscription on lifetime upgrade",
                );
              }
            }
          }

          await pool.query(
            `INSERT INTO users (
                id, is_premium, stripe_customer_id, premium_granted_at,
                premium_plan, premium_status, stripe_subscription_id, updated_at
              )
              VALUES ($1, TRUE, $2, NOW(), $3, 'active', $4, NOW())
              ON CONFLICT (id) DO UPDATE
                SET is_premium = TRUE,
                    stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, users.stripe_customer_id),
                    premium_granted_at = COALESCE(users.premium_granted_at, NOW()),
                    premium_plan = EXCLUDED.premium_plan,
                    premium_status = 'active',
                    -- On lifetime upgrade, clear the old subscription id so
                    -- subsequent subscription.deleted events for that sub
                    -- don't try to revoke entitlement.
                    stripe_subscription_id = CASE
                      WHEN EXCLUDED.premium_plan = 'lifetime' THEN EXCLUDED.stripe_subscription_id
                      ELSE COALESCE(EXCLUDED.stripe_subscription_id, users.stripe_subscription_id)
                    END,
                    cancel_at_period_end = FALSE,
                    current_period_end = CASE
                      WHEN EXCLUDED.premium_plan = 'lifetime' THEN NULL
                      ELSE users.current_period_end
                    END,
                    updated_at = NOW()`,
            [userId, customerId, plan, subscriptionId],
          );
          logger.info(
            { userId, customerId, plan, subscriptionId, supersededSubscriptionId },
            "Granted premium via checkout.session.completed",
          );
          break;
        }

        case "checkout.session.async_payment_succeeded": {
          // Re-emit handling: treat exactly like checkout.session.completed.
          // Stripe sends this when an async payment method (e.g. bank debit)
          // finally clears.
          const customerId = pickCustomerId(obj);
          const userId =
            pickUserId(obj) ?? (await findUserIdForCustomer(customerId));
          if (!userId) break;
          const plan =
            obj?.metadata?.plan === "monthly"
              ? "monthly"
              : obj?.mode === "subscription"
                ? "monthly"
                : "lifetime";
          const subscriptionId =
            typeof obj?.subscription === "string"
              ? obj.subscription
              : (obj?.subscription?.id ?? null);
          await pool.query(
            `INSERT INTO users (
                id, is_premium, stripe_customer_id, premium_granted_at,
                premium_plan, premium_status, stripe_subscription_id, updated_at
              )
              VALUES ($1, TRUE, $2, NOW(), $3, 'active', $4, NOW())
              ON CONFLICT (id) DO UPDATE
                SET is_premium = TRUE,
                    stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, users.stripe_customer_id),
                    premium_granted_at = COALESCE(users.premium_granted_at, NOW()),
                    premium_plan = EXCLUDED.premium_plan,
                    premium_status = 'active',
                    stripe_subscription_id = COALESCE(EXCLUDED.stripe_subscription_id, users.stripe_subscription_id),
                    cancel_at_period_end = FALSE,
                    updated_at = NOW()`,
            [userId, customerId, plan, subscriptionId],
          );
          logger.info(
            { userId, plan },
            "Granted premium via async_payment_succeeded",
          );
          break;
        }

        case "customer.subscription.created":
        case "customer.subscription.updated": {
          const customerId = pickCustomerId(obj);
          const userId =
            pickUserId(obj) ?? (await findUserIdForCustomer(customerId));
          const status: string = obj?.status ?? "active";
          const currentPeriodEnd = tsFromUnix(obj?.current_period_end);
          const cancelAtPeriodEnd = !!obj?.cancel_at_period_end;
          const subscriptionId = obj?.id ?? null;
          // Only flag is_premium FALSE when subscription is in a non-active state.
          const isActive = ["active", "trialing", "past_due"].includes(status);

          if (!userId) {
            logger.warn(
              { subscriptionId, customerId },
              "subscription event with no resolvable userId",
            );
            break;
          }

          await pool.query(
            `UPDATE users
                SET premium_plan = COALESCE(premium_plan, 'monthly'),
                    premium_status = $2,
                    stripe_subscription_id = COALESCE($3, stripe_subscription_id),
                    stripe_customer_id = COALESCE($4, stripe_customer_id),
                    current_period_end = $5,
                    cancel_at_period_end = $6,
                    -- Preserve lifetime premium; only flip monthly users to non-premium when inactive.
                    is_premium = CASE
                      WHEN premium_plan = 'lifetime' THEN is_premium
                      ELSE $7
                    END,
                    updated_at = NOW()
              WHERE id = $1`,
            [
              userId,
              status,
              subscriptionId,
              customerId,
              currentPeriodEnd,
              cancelAtPeriodEnd,
              isActive,
            ],
          );
          logger.info(
            { userId, status, cancelAtPeriodEnd },
            "Synced subscription state",
          );
          break;
        }

        case "customer.subscription.deleted": {
          const customerId = pickCustomerId(obj);
          const userId =
            pickUserId(obj) ?? (await findUserIdForCustomer(customerId));
          if (!userId) break;

          // Lifetime users keep premium; monthly users lose it.
          await pool.query(
            `UPDATE users
                SET premium_status = 'canceled',
                    cancel_at_period_end = FALSE,
                    current_period_end = NULL,
                    is_premium = CASE
                      WHEN premium_plan = 'lifetime' THEN is_premium
                      ELSE FALSE
                    END,
                    updated_at = NOW()
              WHERE id = $1`,
            [userId],
          );
          logger.info({ userId }, "Subscription canceled");
          break;
        }

        default:
          // Other events handled by stripe-replit-sync only.
          break;
      }

      res.status(200).json({ received: true });
    } catch (err) {
      logger.error({ err }, "Stripe webhook processing failed");
      res.status(400).json({ error: "Webhook processing failed" });
    }
  },
];
