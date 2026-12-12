import dbContext from "../context/dbContext";
import { HttpError } from "../middleware/errors";

export type Level = "usual" | "sometimes" | "never";

const LEVELS: Level[] = ["usual", "sometimes", "never"];
const STORE_KEY = /^[a-z0-9-]{1,50}$/;
const MAX_STORES = 30;

/** How often the user shops at each store, by store key; a store left out is "sometimes". */
export async function levels(userId: string): Promise<{ levels: Record<string, Level> }> {
  const result = await dbContext.query(
    "SELECT store_key, level FROM store_preferences WHERE user_id = $1 AND level <> 'sometimes' ORDER BY store_key",
    [userId]
  );
  return { levels: Object.fromEntries(result.rows.map((r: any) => [r.store_key, r.level])) };
}

/** Replaces all of the user's store levels. */
export async function save(userId: string, body: any) {
  const value = body?.levels;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "Invalid levels");
  const entries = Object.entries(value);
  if (entries.length > MAX_STORES || !entries.every(([k, l]) => STORE_KEY.test(k) && LEVELS.includes(l as Level))) {
    throw new HttpError(400, "Invalid levels");
  }
  const kept = entries.filter(([, l]) => l !== "sometimes");
  const client = await dbContext.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM store_preferences WHERE user_id = $1", [userId]);
    for (const [key, level] of kept) {
      await client.query("INSERT INTO store_preferences (user_id, store_key, level) VALUES ($1, $2, $3)", [userId, key, level]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return levels(userId);
}
