SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.reminder_settings (
  user_id uuid PRIMARY KEY REFERENCES unwash.users(id) ON DELETE CASCADE,
  -- The latest choice is 11:15 PM, so a late run still falls on the same day.
  minute_of_day smallint NOT NULL CHECK (minute_of_day BETWEEN 0 AND 1395 AND minute_of_day % 15 = 0),
  last_opened_at timestamptz NOT NULL,
  last_reminder_date date,
  -- The day whose chosen time had already passed when it was chosen.
  skipped_date date
);

CREATE TABLE unwash.push_subscriptions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (length(endpoint) BETWEEN 1 AND 2048),
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX push_subscriptions_user_idx ON unwash.push_subscriptions (user_id);

ALTER TABLE unwash.reminder_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.push_subscriptions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON unwash.reminder_settings TO unwash_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON unwash.push_subscriptions TO unwash_api;
CREATE POLICY runtime_read_reminder_settings ON unwash.reminder_settings FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_reminder_settings ON unwash.reminder_settings FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_reminder_settings ON unwash.reminder_settings FOR UPDATE TO unwash_api USING (true) WITH CHECK (true);
CREATE POLICY runtime_manage_push_subscriptions ON unwash.push_subscriptions FOR ALL TO unwash_api USING (true) WITH CHECK (true);
