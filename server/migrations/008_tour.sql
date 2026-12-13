-- The walkthrough "How Baskit works": shown once to a new account, then only from the profile.
-- Accounts from before it existed already know their way around.
ALTER TABLE users ADD COLUMN IF NOT EXISTS tour_done BOOLEAN NOT NULL DEFAULT false;
UPDATE users SET tour_done = true;
