SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.lesson_instances
  ADD COLUMN reading_sentence_ids text[],
  ADD CONSTRAINT lesson_instances_reading_sentence_ids_check
    CHECK (cardinality(reading_sentence_ids) <= 3);

GRANT UPDATE (reading_sentence_ids, completed_at) ON unwash.lesson_instances TO unwash_api;

ALTER TABLE unwash.learning_events
  ALTER COLUMN character_id DROP NOT NULL,
  ADD COLUMN reason text,
  DROP CONSTRAINT learning_events_lesson_id_character_id_kind_key,
  DROP CONSTRAINT learning_events_kind_check,
  ADD CONSTRAINT learning_events_scope_key UNIQUE NULLS NOT DISTINCT (lesson_id, character_id, kind, reason),
  ADD CONSTRAINT learning_events_kind_check CHECK (kind IN (
    'character_assigned', 'character_learned', 'marked_already_known', 'character_requeued',
    'lesson_completed'
  )),
  ADD CONSTRAINT learning_events_character_check CHECK ((kind = 'lesson_completed') = (character_id IS NULL)),
  ADD CONSTRAINT learning_events_reason_check CHECK (reason IS NULL OR (kind = 'character_requeued' AND reason = 'context'));
