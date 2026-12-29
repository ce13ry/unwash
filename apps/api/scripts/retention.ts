import type { Pool } from 'pg';

const batchSize = 1000;
// Practice detail lasts until the learner's week ends on Sunday night.
const beforeThisWeek = `entry.occurred_at < (
  select date_trunc('week', statement_timestamp() at time zone learner.timezone) at time zone learner.timezone
  from unwash.users learner where learner.id = entry.user_id
)`;
const targets = [
  {
    table: 'operation_idempotency',
    keys: ['user_id', 'operation_id'],
    time: 'expires_at',
    eligible: 'entry.expires_at <= statement_timestamp()',
  },
  {
    table: 'practice_attempts',
    keys: ['user_id', 'pass_id', 'position'],
    time: 'occurred_at',
    eligible: beforeThisWeek,
  },
  {
    table: 'practice_decisions',
    keys: ['user_id', 'pass_id'],
    time: 'occurred_at',
    eligible: beforeThisWeek,
  },
  {
    table: 'learning_events',
    keys: ['id'],
    time: 'occurred_at',
    eligible: `
      entry.kind in ('character_assigned', 'lesson_completed')
      and entry.occurred_at < statement_timestamp() - interval '90 days'
      and exists (
        select from unwash.lesson_instances lesson
        where lesson.id = entry.lesson_id
          and lesson.completed_at is not null
      )
    `,
  },
] as const;

// Each query commits its own batch. A locked row stays eligible for a later run.
export async function runRetention(
  database: Pick<Pool, 'query'>,
  apply = false,
) {
  const results = [];
  for (const { table, keys, time, eligible } of targets) {
    const relation = 'unwash.' + table;
    const candidates = `
      select ${keys.map((key) => 'entry.' + key).join(', ')}, entry.${time} as cutoff_time
      from ${relation} entry
      where ${eligible}
      order by entry.${time}
      limit $1
    `;
    const {
      rows: [result],
    } = await database.query<{ count: number; oldest: Date | null }>(
      apply
        ? `with candidates as (${candidates} for update of entry skip locked),
            removed as (
              delete from ${relation} entry using candidates
              where ${keys.map((key) => `entry.${key} = candidates.${key}`).join(' and ')}
              returning candidates.cutoff_time
            )
            select count(*)::int as count, min(cutoff_time) as oldest from removed`
        : `select count(*)::int as count, min(cutoff_time) as oldest from (${candidates}) preview`,
      [batchSize],
    );
    if (!result) throw new Error('Retention query returned no result.');
    results.push({ table, count: result.count, oldest: result.oldest });
  }
  return results;
}
