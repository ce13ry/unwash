SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.lesson_instances
  ADD COLUMN current_section text,
  ADD COLUMN checkpoint_revision uuid,
  ADD CONSTRAINT lesson_instances_checkpoint_check CHECK (
    (current_section IS NULL AND checkpoint_revision IS NULL)
    OR (current_section IS NOT NULL AND current_section IN ('warmup', 'learn', 'review', 'read')
      AND uuid_extract_version(checkpoint_revision) IS NOT DISTINCT FROM 7)
  );

GRANT UPDATE (current_section, checkpoint_revision) ON unwash.lesson_instances TO unwash_api;
CREATE POLICY runtime_move_checkpoint ON unwash.lesson_instances FOR UPDATE TO unwash_api USING (true);
