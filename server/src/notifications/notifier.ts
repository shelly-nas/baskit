import webpush from "web-push";
import { config } from "../config";
import dbContext from "../context/dbContext";
import { collectNews, message, type FavoriteRow, type Settings } from "./digest";
import { scraper as liveScraper, type Scraper } from "./scraper";

export interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Sends one push message; rejects with `statusCode` 404 or 410 when the device is gone. */
export type Sender = (subscription: Subscription, payload: string) => Promise<unknown>;

const webPushSender: Sender = (subscription, payload) =>
  webpush.sendNotification(
    { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
    payload,
    {
      vapidDetails: { subject: config.push.subject, publicKey: config.push.publicKey!, privateKey: config.push.privateKey! },
      // A phone that is off for the day still gets it, a stale one not.
      TTL: 12 * 60 * 60,
    }
  );

let sender: Sender = webPushSender;

/** Tests swap the push service for a fake. */
export function useSender(next: Sender | null): void {
  sender = next ?? webPushSender;
}

export const pushConfigured = () => !!(config.push.publicKey && config.push.privateKey);

/** "2026-12-07" in the server's time zone (TZ). */
export const localDate = (date: Date) => date.toLocaleDateString("sv-SE");

/**
 * Sends a message to every device of the user. A device the push service no
 * longer knows is forgotten. True when at least one device got it.
 */
export async function sendToUser(userId: string, msg: { title: string; body: string; url: string }): Promise<boolean> {
  const subscriptions = await dbContext.query(
    "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1",
    [userId]
  );
  let delivered = false;
  for (const subscription of subscriptions.rows as Subscription[]) {
    try {
      await sender(subscription, JSON.stringify(msg));
      delivered = true;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await dbContext.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [subscription.endpoint]);
      } else {
        console.warn(`Push to a device of ${userId} failed: ${(error as Error).message}`);
      }
    }
  }
  return delivered;
}

/**
 * One round: every user with a device, stores and a switch on, who had no
 * notification today, gets one when something is new for them. Before
 * NOTIFY_HOUR nothing is sent. Returns the number of users notified.
 */
export async function notifyAll(now: Date, scraper: Scraper = liveScraper): Promise<number> {
  if (now.getHours() < config.notifyHour) return 0;
  const today = localDate(now);
  const due = await dbContext.query(
    `SELECT s.user_id, s.stores, s.favorites, s.new_offers
     FROM notification_settings s
     WHERE cardinality(s.stores) > 0 AND (s.favorites OR s.new_offers)
       AND (s.last_sent_on IS NULL OR s.last_sent_on < $1::date)
       AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = s.user_id)`,
    [today]
  );
  let notified = 0;
  for (const row of due.rows as (Settings & { user_id: string })[]) {
    const favorites = await dbContext.query(
      "SELECT name, product_id, supermarket_key FROM favorites WHERE user_id = $1 ORDER BY created_at",
      [row.user_id]
    );
    const told = await dbContext.query("SELECT offer_key FROM notified_offers WHERE user_id = $1", [row.user_id]);
    const news = await collectNews(
      row,
      favorites.rows as FavoriteRow[],
      new Set(told.rows.map((r) => r.offer_key as string)),
      scraper
    );
    if (news.length === 0) continue;
    if (!(await sendToUser(row.user_id, message(news)))) continue;
    await dbContext.query(
      `INSERT INTO notified_offers (user_id, offer_key) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`,
      [row.user_id, news.map((n) => n.key)]
    );
    await dbContext.query("UPDATE notification_settings SET last_sent_on = $2::date WHERE user_id = $1", [
      row.user_id,
      today,
    ]);
    notified++;
  }
  // Offers run for a week or two; after 60 days a key can go.
  await dbContext.query("DELETE FROM notified_offers WHERE notified_at < now() - interval '60 days'");
  return notified;
}

/** Checks every 30 minutes; nothing runs without VAPID keys. */
export function startNotifier(): void {
  if (!pushConfigured()) {
    console.log("Push notifications off: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set");
    return;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const count = await notifyAll(new Date());
      if (count) console.log(`Sent notifications to ${count} user(s)`);
    } catch (error) {
      console.error("Notifications failed:", error);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 60_000).unref();
  setInterval(tick, 30 * 60_000).unref();
}
