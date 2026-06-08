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
  // Additive columns. All idempotent.
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;`);
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;`,
  );
  // Subscription / billing columns.
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_plan TEXT;`, // 'monthly' | 'lifetime' | NULL
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS premium_status TEXT;`, // 'active'|'past_due'|'canceled'|'incomplete'|...
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;`,
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ;`,
  );
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE;`,
  );
  // Grandfathering: everyone who already had a user row at the time of this
  // migration keeps full access to saved trips / savings tracker / etc. New
  // users (rows created after this migration runs) default to FALSE and must
  // upgrade to premium. We achieve this by adding the column with DEFAULT TRUE
  // — which backfills existing rows — and then immediately switching the
  // default to FALSE for any future inserts.
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS grandfathered BOOLEAN NOT NULL DEFAULT TRUE;`,
  );
  await pool.query(
    `ALTER TABLE users ALTER COLUMN grandfathered SET DEFAULT FALSE;`,
  );
  // Free-tier trip-calculation counter. Counts completed calculations so free
  // users can be limited (and warned) before being pushed to upgrade. Premium /
  // grandfathered users are unlimited and never consume this counter.
  await pool.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS free_calculations_used INTEGER NOT NULL DEFAULT 0;`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS users_stripe_customer_id_idx ON users (stripe_customer_id);`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS users_stripe_subscription_id_idx ON users (stripe_subscription_id);`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at DESC);`,
  );
  logger.info("initDb: users table ready");

  // --- Saved trips (My Trips dashboard) ---
  await pool.query(`
    CREATE TABLE IF NOT EXISTS saved_trips (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      destination TEXT NOT NULL,
      start_date TIMESTAMPTZ,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS saved_trips_user_idx ON saved_trips (user_id, updated_at DESC);`,
  );
  logger.info("initDb: saved_trips table ready");

  // --- Live savings tracker (premium feature) ---
  // One row per trip with the user's current balance + monthly contribution.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trip_savings (
      trip_id TEXT PRIMARY KEY REFERENCES saved_trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      current_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      monthly_contribution NUMERIC(12,2) NOT NULL DEFAULT 0,
      target_amount NUMERIC(12,2),
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS trip_savings_user_idx ON trip_savings (user_id);`,
  );
  // History of every manual savings update for transparency + future analytics.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trip_savings_entries (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES saved_trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      amount NUMERIC(12,2) NOT NULL,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS trip_savings_entries_trip_idx ON trip_savings_entries (trip_id, created_at DESC);`,
  );
  logger.info("initDb: trip_savings tables ready");

  // --- Group expense splitter (premium feature) ---
  // Travelers attached to a trip. Owner-scoped via the trip relationship.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trip_travelers (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES saved_trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3A7A78',
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS trip_travelers_trip_idx ON trip_travelers (trip_id, sort_order);`,
  );
  // Shared expenses. `shares` is a snapshot { travelerId: amount } so adding
  // or removing a traveler later doesn't retroactively rewrite history.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trip_split_expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES saved_trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT,
      amount NUMERIC(12,2) NOT NULL,
      paid_by TEXT NOT NULL,
      split_mode TEXT NOT NULL DEFAULT 'even',
      shares JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS trip_split_expenses_trip_idx ON trip_split_expenses (trip_id, created_at DESC);`,
  );
  logger.info("initDb: trip_split tables ready");

  // --- In-Trip Expense Tracker (premium feature) ---
  // Per-trip toggle so users opt-in to the tracker explicitly. Off by default.
  await pool.query(
    `ALTER TABLE saved_trips ADD COLUMN IF NOT EXISTS expense_tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE;`,
  );
  // Manually-logged expenses incurred during the trip.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trip_expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES saved_trips(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      amount NUMERIC(12,2) NOT NULL,
      category TEXT NOT NULL,
      note TEXT,
      spent_on DATE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS trip_expenses_trip_idx ON trip_expenses (trip_id, spent_on DESC, created_at DESC);`,
  );
  logger.info("initDb: trip_expenses table ready");
}
