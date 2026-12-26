SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.lesson_items
  ALTER COLUMN position TYPE integer,
  DROP CONSTRAINT lesson_items_position_check,
  ADD COLUMN replaces_position integer,
  ADD CONSTRAINT lesson_items_position_check CHECK (
    (replaces_position IS NULL AND position BETWEEN 1 AND 10)
    OR (replaces_position IS NOT NULL AND replaces_position < position)
  ),
  ADD CONSTRAINT lesson_items_replaces_once UNIQUE (lesson_id, replaces_position),
  ADD CONSTRAINT lesson_items_replaces_item_fkey FOREIGN KEY (lesson_id, replaces_position)
    REFERENCES unwash.lesson_items(lesson_id, position);
