import dbContext from "../context/dbContext";

/**
 * When the user last opened Offers. A store whose newest offer came in later
 * has new offers for them. The first time it is now: no news on day one.
 */
export async function offersSeen(userId: string): Promise<{ offers_seen_at: string }> {
  const result = await dbContext.query(
    `INSERT INTO user_news (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
     RETURNING offers_seen_at`,
    [userId]
  );
  return { offers_seen_at: result.rows[0].offers_seen_at };
}

/** The user opened Offers: what is there now is seen. */
export async function markOffersSeen(userId: string): Promise<{ offers_seen_at: string }> {
  const result = await dbContext.query(
    `INSERT INTO user_news (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET offers_seen_at = now()
     RETURNING offers_seen_at`,
    [userId]
  );
  return { offers_seen_at: result.rows[0].offers_seen_at };
}
