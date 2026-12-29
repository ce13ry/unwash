SET LOCAL ROLE unwash_owner;

-- Practice detail lasts until the learner's week ends on Sunday night. The
-- runtime may delete only rows from before the learner's current week.
ALTER POLICY runtime_expire_practice_attempts ON unwash.practice_attempts
  USING (occurred_at < (
    SELECT date_trunc('week', now() AT TIME ZONE u.timezone) AT TIME ZONE u.timezone
    FROM unwash.users u WHERE u.id = practice_attempts.user_id
  ));
ALTER POLICY runtime_expire_practice_decisions ON unwash.practice_decisions
  USING (occurred_at < (
    SELECT date_trunc('week', now() AT TIME ZONE u.timezone) AT TIME ZONE u.timezone
    FROM unwash.users u WHERE u.id = practice_decisions.user_id
  ));
