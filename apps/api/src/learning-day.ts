import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

export function isNamedTimezone(zone: string) {
  if (!/^[a-z][a-z0-9_+/-]*$/iu.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export async function readLearningDay(
  database: NodePgDatabase,
  timezone: string,
  startedAt: Date,
  instant?: Date,
) {
  const {
    rows: [day],
  } = await database.execute<{
    localDate: string;
    weekday: number;
    serverNow: string;
    nextUnlock: string;
    week: { date: string; weekday: number; scheduled: boolean }[];
  }>(sql`
    with clock as (select ${instant ? sql`${instant.toISOString()}::timestamptz` : sql`clock_timestamp()`} as now),
    local_day as (
      select now, (now at time zone ${timezone})::date as day,
        (${startedAt.toISOString()}::timestamptz at time zone ${timezone})::date as started
      from clock
    ), boundary as (
      select *, (day + 1)::timestamp as midnight from local_day
    )
    select to_char(day, 'YYYY-MM-DD') as "localDate",
      extract(isodow from day)::int as weekday,
      to_char(now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "serverNow",
      (
        select to_char(min(candidate) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        from (values
          (midnight at time zone ${timezone}),
          (((midnight - interval '1 day') at time zone ${timezone}) + interval '24 hours')
        ) as unlock(candidate)
        where candidate at time zone ${timezone} >= midnight
      ) as "nextUnlock",
      (select jsonb_agg(jsonb_build_object(
        'date', to_char(monday + offset_days, 'YYYY-MM-DD'),
        'weekday', offset_days + 1,
        'scheduled', monday + offset_days >= started
      ) order by offset_days)
      from generate_series(0, 6) as offset_days) as week
    from boundary
    cross join lateral (select day - (extract(isodow from day)::int - 1) as monday) as week_start
  `);
  return day!;
}
