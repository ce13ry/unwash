SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.user_milestone_completions (
  user_id uuid NOT NULL REFERENCES unwash.users(id) ON DELETE CASCADE,
  milestone_id text NOT NULL,
  lesson_id uuid NOT NULL REFERENCES unwash.lesson_instances(id) ON DELETE CASCADE,
  rank smallint NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  presented_at timestamptz,
  PRIMARY KEY (user_id, milestone_id),
  CONSTRAINT user_milestone_completions_rank_check CHECK (rank BETWEEN 1 AND 100),
  CONSTRAINT user_milestone_completions_presented_at_check CHECK (presented_at >= completed_at)
);

CREATE INDEX user_milestone_completions_lesson_idx ON unwash.user_milestone_completions (lesson_id);

ALTER TABLE unwash.user_milestone_completions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.user_milestone_completions TO unwash_api;
GRANT UPDATE (presented_at) ON unwash.user_milestone_completions TO unwash_api;
CREATE POLICY runtime_read_milestone_completions ON unwash.user_milestone_completions FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_award_milestones ON unwash.user_milestone_completions FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_present_milestones ON unwash.user_milestone_completions FOR UPDATE TO unwash_api
  USING (presented_at IS NULL) WITH CHECK (presented_at IS NOT NULL);
