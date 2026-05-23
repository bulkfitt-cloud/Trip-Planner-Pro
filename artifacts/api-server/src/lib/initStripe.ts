// Stripe initialization: runs migrations, sets up the managed webhook,
// and backfills existing Stripe data into Postgres.
import { logger } from "./logger";
import { getStripeSync } from "./stripeClient";

let initialized = false;

function appBaseUrl(): string | null {
  const domains = process.env.REPLIT_DOMAINS?.split(",").filter(Boolean) ?? [];
  if (domains[0]) return `https://${domains[0]}`;
  if (process.env.REPLIT_DEV_DOMAIN) return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  return null;
}

export async function initStripe(): Promise<void> {
  if (initialized) return;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set, skipping Stripe init");
    return;
  }

  try {
    const { runMigrations } = await import("stripe-replit-sync");
    await runMigrations({ databaseUrl });
    logger.info("initStripe: migrations complete");

    const stripeSync = await getStripeSync();

    const baseUrl = appBaseUrl();
    if (baseUrl) {
      try {
        await stripeSync.findOrCreateManagedWebhook(
          `${baseUrl}/api/stripe/webhook`,
        );
        logger.info({ baseUrl }, "initStripe: managed webhook ready");
      } catch (err) {
        logger.error({ err }, "initStripe: managed webhook setup failed");
      }
    } else {
      logger.warn("initStripe: no public URL detected, skipping webhook setup");
    }

    try {
      await stripeSync.syncBackfill();
      logger.info("initStripe: syncBackfill complete");
    } catch (err) {
      logger.error({ err }, "initStripe: syncBackfill failed");
    }

    initialized = true;
  } catch (err) {
    logger.error({ err }, "initStripe failed");
  }
}
