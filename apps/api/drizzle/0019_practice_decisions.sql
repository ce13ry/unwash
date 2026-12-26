SET LOCAL ROLE unwash_owner;

-- One row per answered difficulty prompt. Attempts up to a decision no longer
-- count toward the next prompt.
CREATE TABLE unwash.practice_decisions (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  pass_id uuid NOT NULL,
  track_id uuid NOT NULL REFERENCES unwash.tracks(id),
  character_id text NOT NULL,
  choice text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pass_id),
  CONSTRAINT practice_decisions_choice_check CHECK (choice IN ('send_back', 'keep_practicing'))
);

ALTER TABLE unwash.practice_decisions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON unwash.practice_decisions TO unwash_api;
CREATE POLICY runtime_read_practice_decisions ON unwash.practice_decisions FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_record_practice_decisions ON unwash.practice_decisions FOR INSERT TO unwash_api WITH CHECK (true);

-- The runtime may delete practice detail only after its 35-day retention.
GRANT DELETE ON unwash.practice_attempts TO unwash_api;
CREATE POLICY runtime_expire_practice_attempts ON unwash.practice_attempts FOR DELETE TO unwash_api
  USING (occurred_at < now() - interval '35 days');
CREATE POLICY runtime_expire_practice_decisions ON unwash.practice_decisions FOR DELETE TO unwash_api
  USING (occurred_at < now() - interval '35 days');

ALTER TABLE unwash.character_requeues
  DROP CONSTRAINT character_requeues_source_check,
  ADD CONSTRAINT character_requeues_source_check CHECK (source IN ('library', 'practice'));
