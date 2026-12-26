import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { readAccountDay } from './learning-day';
import { loadLearningAccount } from './onboarding-completion';

export const activityMonthInput = z.strictObject({
  month: z.string().regex(/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/),
});

export function activityState({
  completed,
  weekday,
  scheduled,
  past,
}: {
  completed: boolean;
  weekday: number;
  scheduled: boolean;
  past: boolean;
}) {
  if (completed) return 'completed';
  if (weekday === 7) return 'review';
  return scheduled && past ? 'missed' : 'open';
}

type ActivityDate = {
  date: string;
  weekday: number;
  completed: boolean;
  scheduled: boolean;
  reportWeek: string | null;
};

export function getActivityMonth(
  database: NodePgDatabase,
  userId: string,
  { month }: z.infer<typeof activityMonthInput>,
  clock?: () => Date,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      const today = await readAccountDay(tx, userId, account, clock?.());
      const {
        rows: [result],
      } = await tx.execute<{
        previousMonth: string | null;
        nextMonth: string | null;
        totalDaysLearned: number;
        dates: ActivityDate[];
      }>(sql`
      with bounds as (
        select ${month + '-01'}::date as month,
          least((${account.startedAt.toISOString()}::timestamptz at time zone ${account.timezone})::date,
            ${today.localDate}::date) as started,
          ${today.localDate}::date as today
      ),
      days as (
        select day::date as date from bounds
        cross join lateral generate_series(month::timestamp, month + interval '1 month - 1 day', interval '1 day') as day
        where month between date_trunc('month', started) and date_trunc('month', today)
      )
      select
        case when month > date_trunc('month', started) then to_char(month - interval '1 month', 'YYYY-MM') end as "previousMonth",
        case when month < date_trunc('month', today) then to_char(month + interval '1 month', 'YYYY-MM') end as "nextMonth",
        (select count(*)::int from unwash.lesson_instances
         where user_id = ${userId} and completed_at is not null) as "totalDaysLearned",
        coalesce((select jsonb_agg(jsonb_build_object(
          'date', to_char(days.date, 'YYYY-MM-DD'),
          'weekday', extract(isodow from days.date)::int,
          'completed', lesson.completed_at is not null,
          'scheduled', days.date between started and today and not exists (
            select from unwash.learning_timezone_changes changes
            where changes.user_id = ${userId} and changes.effective_at <= ${today.serverNow}::timestamptz
              and days.date > changes.prior_date and days.date < changes.next_date
          ),
          'reportWeek', to_char(report.week_start, 'YYYY-MM-DD')
        ) order by days.date)
        from days
        left join unwash.lesson_instances lesson on lesson.user_id = ${userId} and lesson.local_date = days.date
        left join unwash.weekly_reports report on report.user_id = ${userId}
          and extract(isodow from days.date) = 7 and report.week_start = days.date - 6
        ), '[]'::jsonb) as dates
      from bounds
    `);
      if (!result?.dates.length)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'ACTIVITY_MONTH_UNAVAILABLE',
        });
      return {
        month,
        today: today.localDate,
        ...result,
        dates: result.dates.map(
          ({ date, weekday, completed, scheduled, reportWeek }) => ({
            date,
            weekday,
            reportWeek,
            state: activityState({
              completed,
              weekday,
              scheduled,
              past: date < today.localDate,
            }),
          }),
        ),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
