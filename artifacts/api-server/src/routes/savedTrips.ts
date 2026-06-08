import { Router } from "express";
import { getAuth } from "@clerk/express";
import { randomUUID } from "node:crypto";
import pool from "../lib/db";
import { hasFullAccessFromRow, isPremiumFromRow } from "../lib/premiumAccess";
import { syncUserFromClerk } from "../lib/userSync";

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

const FREE_TRIP_LIMIT = 1;

// Read-only cap snapshot (used in list response — informational, not for enforcement).
async function readTripCap(userId: string): Promise<{
  atCap: boolean;
  isPremium: boolean;
  count: number;
  limit: number | null;
}> {
  // Ensure the users row exists and the email is populated (e.g. allowlisted
  // users on their very first request) before the premium check reads it.
  await syncUserFromClerk(userId);
  const u = await pool.query<{
    is_premium: boolean;
    grandfathered: boolean;
    email: string | null;
  }>(
    "SELECT is_premium, grandfathered, email FROM users WHERE id = $1",
    [userId],
  );
  const isPremium = isPremiumFromRow(u.rows[0]);
  const hasFullAccess = hasFullAccessFromRow(u.rows[0]);
  const c = await pool.query<{ n: string }>(
    "SELECT COUNT(*)::text AS n FROM saved_trips WHERE user_id = $1",
    [userId],
  );
  const count = Number(c.rows[0]?.n ?? 0);
  const limit = hasFullAccess ? null : FREE_TRIP_LIMIT;
  return { atCap: limit !== null && count >= limit, isPremium, count, limit };
}

/**
 * Atomically insert a saved_trip while enforcing the per-user cap.
 * Uses a transaction with SELECT ... FOR UPDATE on the users row to serialize
 * concurrent create/duplicate requests for the same user.
 */
async function insertSavedTripWithCap(
  userId: string,
  row: {
    id: string;
    title: string;
    destination: string;
    startDate: string | null;
    dataJson: string;
  },
): Promise<{ ok: true } | { ok: false; status: number; body: any }> {
  // Ensure the users row exists and email is populated BEFORE the transaction,
  // so the FOR UPDATE lock below finds a row (e.g. allowlisted users on their
  // very first request).
  await syncUserFromClerk(userId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const u = await client.query<{
      is_premium: boolean;
      grandfathered: boolean;
      email: string | null;
    }>(
      "SELECT is_premium, grandfathered, email FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    const hasFullAccess = hasFullAccessFromRow(u.rows[0]);
    const limit = hasFullAccess ? null : FREE_TRIP_LIMIT;
    if (limit !== null) {
      const c = await client.query<{ n: string }>(
        "SELECT COUNT(*)::text AS n FROM saved_trips WHERE user_id = $1",
        [userId],
      );
      const count = Number(c.rows[0]?.n ?? 0);
      if (count >= limit) {
        await client.query("ROLLBACK");
        return {
          ok: false,
          status: 403,
          body: {
            error:
              "Free plan supports 1 saved trip. Upgrade to Premium for unlimited.",
            code: "trip_limit",
            limit,
            count,
          },
        };
      }
    }
    await client.query(
      `INSERT INTO saved_trips (id, user_id, title, destination, start_date, data)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        row.id,
        userId,
        row.title,
        row.destination,
        row.startDate,
        row.dataJson,
      ],
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    client.release();
  }
}

function deriveTitle(input: unknown, data: Record<string, unknown>): string {
  if (typeof input === "string" && input.trim().length > 0) {
    return input.trim().slice(0, 120);
  }
  const dest = typeof data.destination === "string" ? data.destination : "";
  return (dest.trim() || "Untitled Trip").slice(0, 120);
}

// List all saved trips for the current user
router.get("/saved-trips", requireAuth, async (req: any, res: any) => {
  try {
    const result = await pool.query(
      `SELECT id, title, destination, start_date, data, created_at, updated_at
       FROM saved_trips
       WHERE user_id = $1
       ORDER BY updated_at DESC`,
      [req.userId],
    );
    const cap = await readTripCap(req.userId);
    res.json({
      trips: result.rows,
      isPremium: cap.isPremium,
      count: cap.count,
      limit: cap.limit,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load saved trips" });
  }
});

// Create a new saved trip
router.post("/saved-trips", requireAuth, async (req: any, res: any) => {
  const { data, title } = req.body ?? {};
  if (!data || typeof data !== "object") {
    return res.status(400).json({ error: "Missing trip data" });
  }
  try {
    const id = randomUUID();
    const finalTitle = deriveTitle(title, data);
    const destination =
      typeof data.destination === "string" && data.destination.trim()
        ? data.destination.trim()
        : "Untitled Trip";
    const startDate =
      typeof data.startDate === "string" && data.startDate.length > 0
        ? data.startDate
        : null;
    const result = await insertSavedTripWithCap(req.userId, {
      id,
      title: finalTitle,
      destination,
      startDate,
      dataJson: JSON.stringify(data),
    });
    if (!result.ok) {
      return res.status(result.status).json(result.body);
    }
    res.json({ id, success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save trip" });
  }
});

// Get a single saved trip
router.get("/saved-trips/:id", requireAuth, async (req: any, res: any) => {
  try {
    const result = await pool.query(
      `SELECT id, title, destination, start_date, data, created_at, updated_at
       FROM saved_trips
       WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.userId],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }
    res.json({ trip: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Failed to load trip" });
  }
});

// Update an existing saved trip
router.put("/saved-trips/:id", requireAuth, async (req: any, res: any) => {
  const { data, title } = req.body ?? {};
  if (!data || typeof data !== "object") {
    return res.status(400).json({ error: "Missing trip data" });
  }
  try {
    const finalTitle = deriveTitle(title, data);
    const destination =
      typeof data.destination === "string" && data.destination.trim()
        ? data.destination.trim()
        : "Untitled Trip";
    const startDate =
      typeof data.startDate === "string" && data.startDate.length > 0
        ? data.startDate
        : null;
    const result = await pool.query(
      `UPDATE saved_trips
         SET data = $1::jsonb, title = $2, destination = $3, start_date = $4, updated_at = NOW()
       WHERE id = $5 AND user_id = $6
       RETURNING id`,
      [
        JSON.stringify(data),
        finalTitle,
        destination,
        startDate,
        req.params.id,
        req.userId,
      ],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to update trip" });
  }
});

// Duplicate an existing saved trip
router.post(
  "/saved-trips/:id/duplicate",
  requireAuth,
  async (req: any, res: any) => {
    try {
      const src = await pool.query(
        `SELECT title, destination, start_date, data
         FROM saved_trips WHERE id = $1 AND user_id = $2`,
        [req.params.id, req.userId],
      );
      if (src.rows.length === 0) {
        return res.status(404).json({ error: "Not found" });
      }
      const id = randomUUID();
      const row = src.rows[0];
      const result = await insertSavedTripWithCap(req.userId, {
        id,
        title: `${row.title} (copy)`.slice(0, 120),
        destination: row.destination,
        startDate:
          row.start_date instanceof Date
            ? row.start_date.toISOString()
            : (row.start_date ?? null),
        dataJson: JSON.stringify(row.data),
      });
      if (!result.ok) {
        return res.status(result.status).json(result.body);
      }
      res.json({ id, success: true });
    } catch (err) {
      res.status(500).json({ error: "Failed to duplicate trip" });
    }
  },
);

// Delete a saved trip
router.delete("/saved-trips/:id", requireAuth, async (req: any, res: any) => {
  try {
    const result = await pool.query(
      "DELETE FROM saved_trips WHERE id = $1 AND user_id = $2 RETURNING id",
      [req.params.id, req.userId],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Not found" });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete trip" });
  }
});

export default router;
