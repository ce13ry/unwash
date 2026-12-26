SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.learning_events
  DROP CONSTRAINT learning_events_lesson_id_character_id_fkey,
  DROP CONSTRAINT learning_events_kind_check,
  ADD CONSTRAINT learning_events_lesson_id_fkey FOREIGN KEY (lesson_id)
    REFERENCES unwash.lesson_instances(id) ON DELETE CASCADE,
  ADD CONSTRAINT learning_events_kind_check CHECK (kind IN (
    'character_assigned', 'character_learned', 'marked_already_known', 'character_requeued'
  )),
  ADD COLUMN occurred_at timestamptz NOT NULL DEFAULT now();

UPDATE unwash.learning_events AS event SET occurred_at = lesson.assigned_at
FROM unwash.lesson_instances AS lesson WHERE event.lesson_id = lesson.id;

CREATE TABLE unwash.lesson_warmups (
  lesson_id uuid PRIMARY KEY REFERENCES unwash.lesson_instances(id) ON DELETE CASCADE,
  items jsonb NOT NULL CONSTRAINT lesson_warmups_items_check CHECK (jsonb_typeof(items) = 'array')
);

ALTER TABLE unwash.lesson_warmups ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON unwash.lesson_warmups TO unwash_api;
GRANT SELECT ON unwash.learning_events TO unwash_api;
CREATE POLICY runtime_read_warmups ON unwash.lesson_warmups FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_save_warmups ON unwash.lesson_warmups FOR INSERT TO unwash_api WITH CHECK (true);
CREATE POLICY runtime_read_events ON unwash.learning_events FOR SELECT TO unwash_api USING (true);
