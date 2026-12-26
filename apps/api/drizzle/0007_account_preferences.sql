ALTER TABLE unwash.users
  ADD COLUMN onboarding_track_id uuid,
  ADD COLUMN preference_revision uuid,
  ADD CONSTRAINT users_onboarding_track_fkey FOREIGN KEY (onboarding_track_id)
    REFERENCES unwash.tracks (id) ON DELETE RESTRICT;

GRANT SELECT, INSERT ON unwash.users TO unwash_api;
GRANT UPDATE (deleted_at, updated_at, onboarding_status, onboarding_track_id, preference_revision)
  ON unwash.users TO unwash_api;
CREATE POLICY runtime_read_users ON unwash.users FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_users ON unwash.users FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_users ON unwash.users FOR UPDATE TO unwash_api USING (true);

GRANT SELECT, INSERT ON unwash.learning_profiles TO unwash_api;
GRANT UPDATE (track_id, pronunciation_system, updated_at) ON unwash.learning_profiles TO unwash_api;
CREATE POLICY runtime_read_profiles ON unwash.learning_profiles FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_profiles ON unwash.learning_profiles FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_update_profiles ON unwash.learning_profiles FOR UPDATE TO unwash_api USING (true);

GRANT SELECT, INSERT ON unwash.operation_idempotency TO unwash_api;
GRANT UPDATE (result) ON unwash.operation_idempotency TO unwash_api;
CREATE POLICY runtime_read_operations ON unwash.operation_idempotency FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_insert_operations ON unwash.operation_idempotency FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_finish_operations ON unwash.operation_idempotency FOR UPDATE TO unwash_api USING (true);
