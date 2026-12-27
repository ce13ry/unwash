import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getAction } from './daily-assignment';
import { readAccountDay } from './learning-day';
import { selectQueue } from './learning-queue';
import { findLesson } from './lesson-session';
import { loadLearningAccount } from './onboarding-completion';
import type { PushSender, PushTarget } from './push';
import { hasReport } from './weekly';

const messages = {
  lesson: { title: 'Daily lesson', body: "Don't forget your daily lesson." },
  sunday: { title: 'Sunday review', body: "Don't forget your Sunday review." },
};
const windowMinutes = 120;
const maxLearnersAtOnce = 3;
// Leaves time to finish within the function's 30-second limit.
const startWithinMs = 20_000;

/** Learners whose chosen time passed in the last two hours, by their own clock. */
async function findDue(database: NodePgDatabase, now: string) {
  const { rows } = await database.execute<{ userId: string }>(sql`
    select settings.user_id as "userId"
    from unwash.reminder_settings settings
    join unwash.users account on account.id = settings.user_id
    cross join lateral (
      select ${now}::timestamptz at time zone coalesce((
        select timezone from unwash.learning_timezone_changes
        where user_id = account.id and effective_at <= ${now}::timestamptz
        order by effective_at desc limit 1
      ), account.timezone) as time
    ) as local
    where account.deleted_at is null
      and settings.last_opened_at >= ${now}::timestamptz - interval '7 days'
      and settings.last_reminder_date is distinct from local.time::date
      and settings.skipped_date is distinct from local.time::date
      and extract(hour from local.time) * 60 + extract(minute from local.time)
        - settings.minute_of_day >= 0
      and extract(hour from local.time) * 60 + extract(minute from local.time)
        - settings.minute_of_day < ${windowMinutes}
      and exists (select from unwash.push_subscriptions where user_id = account.id)
    order by settings.user_id
  `);
  return rows.map(({ userId }) => userId);
}

/** Uses up the learner's reminder for today and returns what to send, if anything. */
function claimToday(database: NodePgDatabase, userId: string, now: Date) {
  return database.transaction(async (tx) => {
    const account = await loadLearningAccount(tx, userId);
    const day = await readAccountDay(tx, userId, account, now);
    // The update locks the row, so an overlapping run waits here and finds
    // the day already used.
    const { rowCount } = await tx.execute(sql`
      update unwash.reminder_settings set last_reminder_date = ${day.localDate}::date
      where user_id = ${userId} and last_reminder_date is distinct from ${day.localDate}::date
        and skipped_date is distinct from ${day.localDate}::date
    `);
    if (!rowCount) return null;
    const action = getAction(
      day,
      await findLesson(tx, userId, { date: day.localDate }),
      await selectQueue(tx, userId, account),
    );
    const message =
      action === 'start' || action === 'resume'
        ? messages.lesson
        : action === 'sunday' &&
            !(await hasReport(tx, userId, day.week[0]!.date))
          ? messages.sunday
          : null;
    if (!message) return null;
    const { rows: targets } = await tx.execute<PushTarget>(sql`
      select endpoint, p256dh, auth from unwash.push_subscriptions where user_id = ${userId}
    `);
    return { message, targets };
  });
}

export async function sendDueReminders(
  database: NodePgDatabase,
  send: PushSender,
  clock: () => Date = () => new Date(),
) {
  const counts = { claimed: 0, sent: 0, gone: 0, failed: 0 };
  const now = clock();
  const due = await findDue(database, now.toISOString());
  const started = performance.now();

  async function remind(userId: string) {
    const reminder = await claimToday(database, userId, now);
    if (!reminder) return;
    counts.claimed += 1;
    await Promise.all(
      reminder.targets.map(async (target) => {
        const result = await send(target, reminder.message).catch(
          () => 'failed' as const,
        );
        counts[result] += 1;
        if (result === 'gone')
          await database.execute(sql`
            delete from unwash.push_subscriptions
            where user_id = ${userId} and endpoint = ${target.endpoint}
          `);
      }),
    );
  }

  async function work() {
    // Learners left over at the time limit are still due on the next run.
    while (due.length && performance.now() - started < startWithinMs) {
      try {
        await remind(due.shift()!);
      } catch {
        // One learner's bad data must not stop everyone else's reminders.
        counts.failed += 1;
      }
    }
  }
  await Promise.all(Array.from({ length: maxLearnersAtOnce }, work));
  return counts;
}
