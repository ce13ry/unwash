SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.learning_timezone_changes (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  timezone text NOT NULL CHECK (length(timezone) BETWEEN 1 AND 100),
  saved_at timestamptz NOT NULL,
  effective_at timestamptz NOT NULL CHECK (effective_at > saved_at),
  prior_date date NOT NULL,
  next_date date NOT NULL CHECK (next_date > prior_date),
  PRIMARY KEY (user_id, id),
  UNIQUE (user_id, effective_at)
);

ALTER TABLE unwash.learning_timezone_changes ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.learning_timezone_changes TO unwash_api;
CREATE POLICY runtime_read_timezone_changes ON unwash.learning_timezone_changes FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_schedule_timezone_changes ON unwash.learning_timezone_changes FOR INSERT TO unwash_api WITH CHECK (true);

ALTER TABLE unwash.lesson_instances
  ADD COLUMN milestone_order text[];

GRANT UPDATE (milestone_order) ON unwash.lesson_instances TO unwash_api;

UPDATE unwash.lesson_instances AS lesson
SET milestone_order = ARRAY(
  SELECT milestone_id FROM unwash.user_milestone_priorities
  WHERE user_id = lesson.user_id ORDER BY rank
)
WHERE lesson.completed_at IS NULL;
