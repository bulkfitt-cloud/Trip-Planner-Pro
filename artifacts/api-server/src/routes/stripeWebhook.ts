// Stripe webhook handler. Mounted BEFORE express.json() so req.body is a
// raw Buffer. stripe-replit-sync verifies the signature and updates the
// `stripe` schema; we additionally hook checkout.session.completed to flip
// the user's `is_premium` flag in our own users table.
import express, { type Request, type Response } from "express";
import { logger } from "../lib/logger";
import { getStripeSync } from "../lib/stripeClient";
import pool from "../lib/db";

export const webhookPath = "/api/stripe/webhook";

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

      // After stripe-replit-sync persists the event, apply our app-level
      // entitlement: a completed Checkout Session marks the user premium.
      const event = result?.event ?? result;
      if (event?.type === "checkout.session.completed") {
        const session = event.data?.object ?? {};
        const userId =
          session.metadata?.userId ??
          session.client_reference_id ??
          null;
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id ?? null;

        if (userId) {
          await pool.query(
            `INSERT INTO users (id, is_premium, stripe_customer_id, premium_granted_at, updated_at)
             VALUES ($1, TRUE, $2, NOW(), NOW())
             ON CONFLICT (id) DO UPDATE
               SET is_premium = TRUE,
                   stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, users.stripe_customer_id),
                   premium_granted_at = COALESCE(users.premium_granted_at, NOW()),
                   updated_at = NOW()`,
            [userId, customerId],
          );
          logger.info({ userId, customerId }, "Granted premium via webhook");
        } else {
          logger.warn(
            { sessionId: session.id },
            "checkout.session.completed without userId metadata",
          );
        }
      }

      res.status(200).json({ received: true });
    } catch (err) {
      logger.error({ err }, "Stripe webhook processing failed");
      res.status(400).json({ error: "Webhook processing failed" });
    }
  },
];
