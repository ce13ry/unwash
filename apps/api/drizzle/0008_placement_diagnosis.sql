SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.diagnosis_sessions (
  user_id uuid NOT NULL,
  track_id uuid NOT NULL,
  release_id uuid NOT NULL,
  content_version text NOT NULL,
  algorithm_version text NOT NULL,
  revision uuid NOT NULL,
  answers jsonb NOT NULL,
  recommended_level smallint,
  confirmed_at timestamptz,
  PRIMARY KEY (user_id, track_id),
  CONSTRAINT diagnosis_sessions_user_fkey FOREIGN KEY (user_id) REFERENCES unwash.users (id) ON DELETE CASCADE,
  CONSTRAINT diagnosis_sessions_release_fkey FOREIGN KEY (track_id, release_id) REFERENCES unwash.curriculum_releases (track_id, id) ON DELETE RESTRICT,
  CONSTRAINT diagnosis_sessions_level_fkey FOREIGN KEY (track_id, recommended_level) REFERENCES unwash.levels (track_id, ordinal) ON DELETE RESTRICT,
  CONSTRAINT diagnosis_sessions_versions_check CHECK (length(content_version) BETWEEN 1 AND 64 AND length(algorithm_version) BETWEEN 1 AND 64),
  CONSTRAINT diagnosis_sessions_answers_check CHECK (jsonb_typeof(answers) = 'object' AND octet_length(answers::text) <= 2048),
  CONSTRAINT diagnosis_sessions_confirmation_check CHECK (confirmed_at IS NULL OR recommended_level IS NOT NULL)
);

ALTER TABLE unwash.diagnosis_sessions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.diagnosis_sessions TO unwash_api;
GRANT UPDATE (revision, answers, recommended_level, confirmed_at) ON unwash.diagnosis_sessions TO unwash_api;
CREATE POLICY runtime_read_diagnoses ON unwash.diagnosis_sessions FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_diagnoses ON unwash.diagnosis_sessions FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_diagnoses ON unwash.diagnosis_sessions FOR UPDATE TO unwash_api USING (true);

GRANT UPDATE (start_level_ordinal, target_level_ordinal, placement_algorithm_version) ON unwash.learning_profiles TO unwash_api;
