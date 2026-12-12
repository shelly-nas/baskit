-- News in the app (no push): items someone else added to a shared list since
-- you last looked, and new offers at your stores since you last opened Offers.

-- Who last added an item (or put a checked-off one back), and when. Checking
-- off, removing and renaming are not news.
ALTER TABLE lists ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ;
ALTER TABLE lists ADD COLUMN IF NOT EXISTS added_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- When a user last looked at a list (owner and members alike).
CREATE TABLE IF NOT EXISTS list_seen (
    list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, user_id)
);

-- When a user last opened Offers: stores whose newest offer came later have new offers.
CREATE TABLE IF NOT EXISTS user_news (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    offers_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE list_seen IS 'Per list and user: when they last looked (for "added by" news)';
COMMENT ON TABLE user_news IS 'Per user: when they last opened Offers (for new-offers news)';
