SET LOCAL ROLE unwash_owner;

GRANT UPDATE (timezone) ON unwash.users TO unwash_api;

CREATE TABLE unwash.lesson_instances (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  timezone text NOT NULL,
  track_id uuid NOT NULL,
  release_id uuid NOT NULL,
  assigned_at timestamptz NOT NULL,
  completed_at timestamptz,
  CONSTRAINT lesson_instances_completed_at_check CHECK (completed_at >= assigned_at),
  UNIQUE (user_id, local_date),
  FOREIGN KEY (track_id, release_id) REFERENCES unwash.curriculum_releases(track_id, id)
);

CREATE TABLE unwash.lesson_items (
  lesson_id uuid NOT NULL REFERENCES unwash.lesson_instances(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 10),
  character_id text NOT NULL,
  PRIMARY KEY (lesson_id, position),
  UNIQUE (lesson_id, character_id)
);

CREATE TABLE unwash.user_characters (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  track_id uuid NOT NULL REFERENCES unwash.tracks(id),
  character_id text NOT NULL,
  state text NOT NULL CHECK (state IN ('queued', 'assigned', 'learned')),
  queue_priority smallint NOT NULL CHECK (queue_priority BETWEEN 0 AND 1),
  PRIMARY KEY (user_id, track_id, character_id)
);

CREATE TABLE unwash.learning_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lesson_id uuid NOT NULL,
  character_id text NOT NULL,
  kind text NOT NULL CHECK (kind = 'character_assigned'),
  UNIQUE (lesson_id, character_id, kind),
  FOREIGN KEY (lesson_id, character_id) REFERENCES unwash.lesson_items(lesson_id, character_id) ON DELETE CASCADE
);

ALTER TABLE unwash.lesson_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.lesson_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.user_characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.learning_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON unwash.lesson_instances, unwash.lesson_items, unwash.user_characters TO unwash_api;
GRANT UPDATE (state, queue_priority) ON unwash.user_characters TO unwash_api;
GRANT INSERT ON unwash.learning_events TO unwash_api;

CREATE POLICY runtime_read_lessons ON unwash.lesson_instances FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_assign_lessons ON unwash.lesson_instances FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_read_items ON unwash.lesson_items FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_assign_items ON unwash.lesson_items FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_read_characters ON unwash.user_characters FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_characters ON unwash.user_characters FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_characters ON unwash.user_characters FOR UPDATE TO unwash_api USING (true);
CREATE POLICY runtime_record_events ON unwash.learning_events FOR INSERT TO unwash_api WITH CHECK (true);
