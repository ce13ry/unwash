import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/**
 * Deletes flashcard answers and difficulty decisions from before each learner's
 * current week, in the timezone they use now. The deck starts empty each
 * Monday, so nothing reads them. The row policy goes by the account's original
 * timezone, so after a move east they can last up to about a day longer.
 */
export async function clearPastAnswers(
  database: NodePgDatabase,
  clock: () => Date = () => new Date(),
) {
  const now = sql`${clock().toISOString()}::timestamptz`;
  const weekStarts = sql`
    select account.id, date_trunc('week', ${now} at time zone zone.name) at time zone zone.name as at
    from unwash.users account
    cross join lateral (
      select coalesce((
        select timezone from unwash.learning_timezone_changes
        where user_id = account.id and effective_at <= ${now}
        order by effective_at desc limit 1
      ), account.timezone) as name
    ) zone
  `;
  let cleared = 0;
  for (const table of [
    sql`unwash.practice_attempts`,
    sql`unwash.practice_decisions`,
  ]) {
    const { rowCount } = await database.execute(sql`
      delete from ${table} answer using (${weekStarts}) week
      where answer.user_id = week.id and answer.occurred_at < week.at
    `);
    cleared += rowCount ?? 0;
  }
  return cleared;
}
