SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.learning_plans (
  user_id uuid PRIMARY KEY,
  track_id uuid NOT NULL,
  release_id uuid NOT NULL,
  revision uuid NOT NULL,
  ranking_saved boolean NOT NULL,
  CONSTRAINT learning_plans_profile_fkey FOREIGN KEY (user_id) REFERENCES unwash.learning_profiles (user_id) ON DELETE CASCADE,
  CONSTRAINT learning_plans_release_fkey FOREIGN KEY (track_id, release_id) REFERENCES unwash.curriculum_releases (track_id, id) ON DELETE RESTRICT
);

CREATE TABLE unwash.user_milestone_priorities (
  user_id uuid NOT NULL,
  milestone_id text NOT NULL,
  rank smallint NOT NULL,
  PRIMARY KEY (user_id, milestone_id),
  CONSTRAINT user_milestone_priorities_plan_fkey FOREIGN KEY (user_id) REFERENCES unwash.learning_plans (user_id) ON DELETE CASCADE,
  CONSTRAINT user_milestone_priorities_rank_key UNIQUE (user_id, rank),
  CONSTRAINT user_milestone_priorities_rank_check CHECK (rank BETWEEN 1 AND 100),
  CONSTRAINT user_milestone_priorities_id_check CHECK (length(milestone_id) BETWEEN 1 AND 64 AND milestone_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

ALTER TABLE unwash.learning_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE unwash.user_milestone_priorities ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON unwash.learning_plans TO unwash_api;
GRANT UPDATE (revision, ranking_saved) ON unwash.learning_plans TO unwash_api;
GRANT SELECT, INSERT, DELETE ON unwash.user_milestone_priorities TO unwash_api;
CREATE POLICY runtime_read_plans ON unwash.learning_plans FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_plans ON unwash.learning_plans FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_plans ON unwash.learning_plans FOR UPDATE TO unwash_api USING (true);
CREATE POLICY runtime_delete_plans ON unwash.learning_plans FOR DELETE TO unwash_api USING (true);
CREATE POLICY runtime_read_priorities ON unwash.user_milestone_priorities FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_priorities ON unwash.user_milestone_priorities FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_delete_priorities ON unwash.user_milestone_priorities FOR DELETE TO unwash_api USING (true);
GRANT UPDATE (daily_bundle_size) ON unwash.learning_profiles TO unwash_api;
