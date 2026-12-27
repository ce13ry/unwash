SET LOCAL ROLE unwash_owner;

CREATE INDEX practice_attempts_expiry_idx ON unwash.practice_attempts (occurred_at);
CREATE INDEX practice_decisions_expiry_idx ON unwash.practice_decisions (occurred_at);
CREATE INDEX learning_events_compaction_idx ON unwash.learning_events (occurred_at)
  WHERE kind IN ('character_assigned', 'lesson_completed');
