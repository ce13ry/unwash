import type { Pool } from 'pg';

const batchSize = 1000;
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
    eligible: "entry.occurred_at < statement_timestamp() - interval '35 days'",
  },
  {
    table: 'practice_decisions',
    keys: ['user_id', 'pass_id'],
    time: 'occurred_at',
    eligible: "entry.occurred_at < statement_timestamp() - interval '35 days'",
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
        join unwash.weekly_reports report on report.user_id = lesson.user_id
          and report.week_start = date_trunc('week', lesson.local_date::timestamp)::date
        where lesson.id = entry.lesson_id
          and lesson.completed_at is not null
          and (entry.occurred_at at time zone lesson.timezone)::date
            between report.week_start and report.week_start + 6
          and (lesson.completed_at at time zone lesson.timezone)::date
            between report.week_start and report.week_start + 6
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
