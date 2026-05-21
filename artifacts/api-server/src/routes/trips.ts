import { Router } from "express";
import { getAuth } from "@clerk/express";
import pool from "../lib/db";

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

router.get("/trips/current", requireAuth, async (req: any, res: any) => {
  try {
    const result = await pool.query(
      "SELECT data FROM trips WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1",
      [req.userId],
    );
    res.json({ trip: result.rows.length > 0 ? result.rows[0].data : null });
  } catch (err) {
    res.status(500).json({ error: "Failed to load trip" });
  }
});

router.put("/trips/current", requireAuth, async (req: any, res: any) => {
  const { data } = req.body;
  if (!data) {
    return res.status(400).json({ error: "Missing trip data" });
  }
  try {
    await pool.query(
      `INSERT INTO trips (user_id, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE
         SET data = EXCLUDED.data, updated_at = NOW()`,
      [req.userId, JSON.stringify(data)],
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save trip" });
  }
});

export default router;
