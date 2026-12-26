SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.practice_attempts (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  pass_id uuid NOT NULL,
  position integer NOT NULL,
  track_id uuid NOT NULL REFERENCES unwash.tracks(id),
  character_id text NOT NULL,
  mode text NOT NULL,
  result text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pass_id, position),
  CONSTRAINT practice_attempts_position_check CHECK (position >= 1),
  CONSTRAINT practice_attempts_mode_check CHECK (mode IN ('today')),
  CONSTRAINT practice_attempts_result_check CHECK (result IN ('missed', 'got_it'))
);

CREATE INDEX practice_attempts_recent_idx
  ON unwash.practice_attempts (user_id, track_id, character_id, occurred_at DESC);

ALTER TABLE unwash.practice_attempts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.practice_attempts TO unwash_api;
CREATE POLICY runtime_read_practice_attempts ON unwash.practice_attempts FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_record_practice_attempts ON unwash.practice_attempts FOR INSERT TO unwash_api WITH CHECK (true);
