import pool from "./db";
import { logger } from "./logger";

export async function initDb(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT,
      is_premium BOOLEAN NOT NULL DEFAULT FALSE,
      free_export_used_at TIMESTAMPTZ,
      stripe_customer_id TEXT,
      premium_granted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  // Additive columns for the admin/users view. Idempotent.
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;`);
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS users_stripe_customer_id_idx ON users (stripe_customer_id);`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at DESC);`,
  );
  logger.info("initDb: users table ready");
}
