-- The order a user put their lists in (drag on the Lists page). Per user, because a shared
-- list can sit in a different place for everyone. A list without a row comes first, newest first.
CREATE TABLE IF NOT EXISTS list_positions (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    list_id UUID NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    PRIMARY KEY (user_id, list_id)
);
CREATE INDEX IF NOT EXISTS idx_list_positions_list ON list_positions(list_id);
