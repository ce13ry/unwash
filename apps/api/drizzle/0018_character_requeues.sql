SET LOCAL ROLE unwash_owner;

-- Send backs made outside a lesson. Lesson decisions stay in learning_events.
CREATE TABLE unwash.character_requeues (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  track_id uuid NOT NULL REFERENCES unwash.tracks(id),
  character_id text NOT NULL,
  source text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, operation_id),
  CONSTRAINT character_requeues_source_check CHECK (source IN ('library'))
);

ALTER TABLE unwash.character_requeues ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.character_requeues TO unwash_api;
CREATE POLICY runtime_read_requeues ON unwash.character_requeues FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_record_requeues ON unwash.character_requeues FOR INSERT TO unwash_api WITH CHECK (true);
