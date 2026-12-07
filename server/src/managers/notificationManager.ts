import dbContext from "../context/dbContext";
import { config } from "../config";
import { HttpError } from "../middleware/errors";

const STORE_KEY = /^[a-z0-9-]{1,50}$/;
const MAX_STORES = 30;

/** The user's notification settings; defaults until they save some. */
export async function settings(userId: string) {
  const result = await dbContext.query(
    "SELECT stores, favorites, new_offers FROM notification_settings WHERE user_id = $1",
    [userId]
  );
  const row = result.rows[0] ?? { stores: [], favorites: true, new_offers: false };
  return { public_key: config.push.publicKey, ...row };
}

function storeKeys(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_STORES || !value.every((v) => typeof v === "string" && STORE_KEY.test(v))) {
    throw new HttpError(400, "Invalid stores");
  }
  return [...new Set(value as string[])];
}

function flag(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new HttpError(400, `Invalid ${field}`);
  return value;
}

/** Saves the favorite stores and the two switches. */
export async function save(userId: string, body: any) {
  const stores = storeKeys(body?.stores);
  const favorites = flag(body?.favorites, "favorites");
  const newOffers = flag(body?.new_offers, "new_offers");
  await dbContext.query(
    `INSERT INTO notification_settings (user_id, stores, favorites, new_offers) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET stores = $2, favorites = $3, new_offers = $4, updated_at = now()`,
    [userId, stores, favorites, newOffers]
  );
  return settings(userId);
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || value.length === 0 || value.length > max) throw new HttpError(400, `Invalid ${field}`);
  return value;
}

/**
 * Remembers a device that allowed notifications. A device that was another
 * user's (signed out, someone else signed in) now belongs to this user.
 */
export async function addDevice(userId: string, body: any): Promise<void> {
  const endpoint = text(body?.endpoint, "endpoint", 1000);
  if (!/^https:\/\//.test(endpoint)) throw new HttpError(400, "Invalid endpoint");
  const p256dh = text(body?.keys?.p256dh, "keys", 200);
  const auth = text(body?.keys?.auth, "keys", 200);
  await dbContext.query(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth) VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = $2, p256dh = $3, auth = $4`,
    [endpoint, userId, p256dh, auth]
  );
}

/** Forgets a device of the user; one that is not there is already gone. */
export async function removeDevice(userId: string, body: any): Promise<void> {
  const endpoint = text(body?.endpoint, "endpoint", 1000);
  await dbContext.query("DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2", [endpoint, userId]);
}
