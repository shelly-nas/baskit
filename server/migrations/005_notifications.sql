-- Push notifications (Web Push): the devices of a user, what they want to hear
-- about, and which offers they already heard about.

-- One row per browser or home-screen app that allowed notifications.
CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);

-- stores: supermarket-scraper store keys (supermarkets and drugstores).
-- favorites: favorites newly on offer at those stores; new_offers: those
-- stores have new offers. At most one notification a day (last_sent_on).
CREATE TABLE IF NOT EXISTS notification_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    stores TEXT[] NOT NULL DEFAULT '{}',
    favorites BOOLEAN NOT NULL DEFAULT true,
    new_offers BOOLEAN NOT NULL DEFAULT false,
    last_sent_on DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- What a user was told about, so an offer (or a store's new offers) is told once.
-- offer_key: "offer:<product id>:<offer end>" or "store:<key>:<newest offer time>".
CREATE TABLE IF NOT EXISTS notified_offers (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    offer_key TEXT NOT NULL,
    notified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, offer_key)
);

COMMENT ON TABLE push_subscriptions IS 'Web Push subscriptions, one per device that allowed notifications';
COMMENT ON TABLE notification_settings IS 'Per user: favorite stores and which notifications to send';
COMMENT ON TABLE notified_offers IS 'Offers and store updates a user was notified about (kept 60 days)';
