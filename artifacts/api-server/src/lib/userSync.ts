// Keeps the `users` row in sync with Clerk: ensures a row exists for every
// authenticated user, fills email/name on first sight (or if missing), and
// updates last_seen_at. Designed to be cheap on the hot path: only calls
// Clerk when we're missing the user's email.
import { clerkClient } from "@clerk/express";
import pool from "./db";
import { logger } from "./logger";

function fullName(user: any): string | null {
  const first = user.firstName ?? "";
  const last = user.lastName ?? "";
  const combined = `${first} ${last}`.trim();
  return combined || user.username || null;
}

function primaryEmail(user: any): string | null {
  return (
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses?.[0]?.emailAddress ??
    null
  );
}

export async function syncUserFromClerk(userId: string): Promise<void> {
  try {
    // Cheap check: do we already have email on record?
    const { rows } = await pool.query<{ email: string | null }>(
      `SELECT email FROM users WHERE id = $1`,
      [userId],
    );

    const needsClerkFetch = rows.length === 0 || rows[0]?.email == null;

    if (needsClerkFetch) {
      const user = await clerkClient.users.getUser(userId);
      const email = primaryEmail(user);
      const name = fullName(user);
      await pool.query(
        `INSERT INTO users (id, email, name, last_seen_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW())
         ON CONFLICT (id) DO UPDATE
           SET email = COALESCE(users.email, EXCLUDED.email),
               name  = COALESCE(users.name,  EXCLUDED.name),
               last_seen_at = NOW(),
               updated_at = NOW()`,
        [userId, email, name],
      );
    } else {
      // Just touch last_seen_at — single fast UPDATE, no Clerk call.
      await pool.query(
        `UPDATE users SET last_seen_at = NOW() WHERE id = $1`,
        [userId],
      );
    }
  } catch (err) {
    // Never let user-sync break the request that triggered it.
    logger.warn({ err, userId }, "syncUserFromClerk failed");
  }
}
