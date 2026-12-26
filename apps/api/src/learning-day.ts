import { TRPCError } from '@trpc/server';
import { sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { loadLearningAccount } from './onboarding-completion';

export function isNamedTimezone(zone: string) {
  if (!/^[a-z][a-z0-9_+/-]*$/iu.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export async function validateTimezone(database: NodePgDatabase, zone: string) {
  const {
    rows: [match],
  } = await database.execute<{ name: string }>(sql`
    select name from pg_catalog.pg_timezone_names where lower(name) = lower(${zone})
  `);
  if (!match || !isNamedTimezone(zone))
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'INVALID_TIMEZONE' });
  return canonicalTimezone(match.name);
}

export function canonicalTimezone(zone: string) {
  return new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions()
    .timeZone;
}

export function dateBoundary(date: SQL, timezone: string) {
  return sql`(
    select min(candidate) from (values
      (${date} at time zone ${timezone}),
      (((${date} - interval '1 day') at time zone ${timezone}) + interval '24 hours')
    ) as unlock(candidate)
    where candidate at time zone ${timezone} >= ${date}
  )`;
}

type TimezoneChange = {
  id: string;
  timezone: string;
  effectiveAt: Date;
  savedAt: Date;
  priorDate: string;
};

export async function readTimezonePeriod(
  database: NodePgDatabase,
  userId: string,
  baseline: string,
  instant?: Date,
) {
  const {
    rows: [row],
  } = await database.execute<{
    now: Date;
    effective: TimezoneChange | null;
    pending: TimezoneChange | null;
  }>(sql`
    with clock as (select ${instant ? sql`${instant.toISOString()}::timestamptz` : sql`clock_timestamp()`} as now),
    changes as (
      select id, timezone, effective_at as "effectiveAt", saved_at as "savedAt",
        to_char(prior_date, 'YYYY-MM-DD') as "priorDate"
      from unwash.learning_timezone_changes where user_id = ${userId}
    )
    select now,
      (select row_to_json(c) from changes c where c."effectiveAt" <= now order by c."effectiveAt" desc limit 1) as effective,
      (select row_to_json(c) from changes c where c."effectiveAt" > now order by c."effectiveAt" limit 1) as pending
    from clock
  `);
  const parse = (change: TimezoneChange | null) =>
    change && {
      ...change,
      effectiveAt: new Date(change.effectiveAt),
      savedAt: new Date(change.savedAt),
    };
  const effective = parse(row!.effective);
  return {
    now: new Date(row!.now),
    timezone: effective?.timezone ?? baseline,
    effective,
    pending: parse(row!.pending),
  };
}

export async function readAccountDay(
  database: NodePgDatabase,
  userId: string,
  account: Awaited<ReturnType<typeof loadLearningAccount>>,
  instant?: Date,
) {
  if (!account.timezone)
    throw new TRPCError({ code: 'CONFLICT', message: 'TIMEZONE_REQUIRED' });
  const period = await readTimezonePeriod(
    database,
    userId,
    account.timezone,
    instant,
  );
  const day = await readLearningDay(
    database,
    period.timezone,
    account.startedAt,
    period.now,
    period.pending,
    account.timezone,
  );
  const { rows: gaps } = await database.execute<{
    prior: string;
    next: string;
  }>(sql`
    select to_char(prior_date, 'YYYY-MM-DD') as prior, to_char(next_date, 'YYYY-MM-DD') as next
    from unwash.learning_timezone_changes where user_id = ${userId}
      and effective_at <= ${period.now.toISOString()}::timestamptz
      and next_date > ${day.week[0]!.date}::date and prior_date < ${day.week[6]!.date}::date
  `);
  return {
    ...day,
    timezone: period.timezone,
    periodId: period.effective?.id ?? null,
    week: day.week.map((date) => ({
      ...date,
      scheduled:
        date.scheduled &&
        !gaps.some(({ prior, next }) => prior < date.date && date.date < next),
    })),
  };
}

export async function readLearningDay(
  database: NodePgDatabase,
  timezone: string,
  startedAt: Date,
  instant?: Date,
  pending?: Pick<TimezoneChange, 'priorDate' | 'effectiveAt'> | null,
  baseline = timezone,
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
      select now, least((now at time zone ${timezone})::date, ${pending?.priorDate ?? null}::date) as day,
        (${startedAt.toISOString()}::timestamptz at time zone ${baseline})::date as started
      from clock
    ), boundary as (
      select *, (day + 1)::timestamp as midnight from local_day
    )
    select to_char(day, 'YYYY-MM-DD') as "localDate",
      extract(isodow from day)::int as weekday,
      to_char(now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "serverNow",
      to_char(coalesce(${pending?.effectiveAt.toISOString() ?? null}::timestamptz,
        ${dateBoundary(sql`midnight`, timezone)}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "nextUnlock",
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
