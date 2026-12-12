-- How often a user shops at a store, for the whole app: 'usual' (their own
-- store), 'sometimes' (worth a trip for a good offer) or 'never' (hidden
-- everywhere). A store without a row is 'sometimes'.
CREATE TABLE IF NOT EXISTS store_preferences (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    store_key TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('usual', 'sometimes', 'never')),
    PRIMARY KEY (user_id, store_key)
);

-- The stores picked for notifications were "my stores": they become 'usual'.
INSERT INTO store_preferences (user_id, store_key, level)
SELECT user_id, unnest(stores), 'usual' FROM notification_settings
ON CONFLICT DO NOTHING;

-- When a member first opened a list shared with them; until then it counts as new.
ALTER TABLE list_members ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
UPDATE list_members SET seen_at = added_at WHERE seen_at IS NULL;

COMMENT ON TABLE store_preferences IS 'Per user and store: usual, sometimes or never (default sometimes)';
