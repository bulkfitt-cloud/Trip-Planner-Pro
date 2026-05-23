import app from "./app";
import { logger } from "./lib/logger";
import { initDb } from "./lib/initDb";
import { initStripe } from "./lib/initStripe";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  try {
    await initDb();
  } catch (err) {
    logger.error({ err }, "initDb failed");
  }

  // Stripe init is best-effort: missing/unreachable connector should not
  // prevent the API from serving non-payment endpoints.
  initStripe().catch((err) => {
    logger.error({ err }, "initStripe rejected");
  });

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

void start();
