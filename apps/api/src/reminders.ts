import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { v7 } from 'uuid';
import { z } from 'zod';
import { readAccountDay } from './learning-day';
import { lockLearningAccount } from './onboarding-completion';

const defaultMinute = 17 * 60;
const latestMinute = 23 * 60 + 15;
const maxDevices = 10;
const pushHosts =
  /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)+push\.apple\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/u;

/** The server sends requests to this address, so only browser push hosts pass. */
export const pushEndpoint = z
  .string()
  .max(2048)
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.port === '' &&
      url.username === '' &&
      url.password === '' &&
      pushHosts.test(url.hostname)
    );
  });
const minuteOfDay = z.int().min(0).max(latestMinute).multipleOf(15);
const pushKey = z
  .string()
  .max(200)
  .regex(/^[\w-]+=*$/u);

export const getDeviceInput = z.strictObject({
  endpoint: pushEndpoint.nullable(),
});
export const enableDeviceInput = z.strictObject({
  minuteOfDay,
  subscription: z.strictObject({
    endpoint: pushEndpoint,
    keys: z.strictObject({ p256dh: pushKey, auth: pushKey }),
  }),
});
export const reminderTimeInput = z.strictObject({ minuteOfDay });
export const disableDeviceInput = z.strictObject({ endpoint: pushEndpoint });

export type DeviceState = {
  minuteOfDay: number;
  enabled: boolean;
  publicKey: string | null;
};

export async function getDevice(
  database: NodePgDatabase,
  userId: string,
  { endpoint }: z.infer<typeof getDeviceInput>,
  publicKey: string | null,
): Promise<DeviceState> {
  const {
    rows: [state],
  } = await database.execute<{ minuteOfDay: number | null; enabled: boolean }>(
    sql`
      select
        (select minute_of_day from unwash.reminder_settings where user_id = ${userId}) as "minuteOfDay",
        exists (
          select from unwash.push_subscriptions
          where user_id = ${userId} and endpoint = ${endpoint}
        ) as enabled
    `,
  );
  return {
    minuteOfDay: state!.minuteOfDay ?? defaultMinute,
    enabled: state!.enabled,
    publicKey,
  };
}

async function saveTime(
  tx: NodePgDatabase,
  userId: string,
  minute: number,
  clock?: () => Date,
) {
  const account = await lockLearningAccount(tx, userId);
  const day = await readAccountDay(tx, userId, account, clock?.());
  // A time that has already passed starts tomorrow, unless this account's
  // reminder for today was already due at the same time.
  await tx.execute(sql`
    with today as (
      select ${day.localDate}::date as day, ${day.serverNow}::timestamptz as now,
        extract(hour from local) * 60 + extract(minute from local) >= ${minute} as passed,
        exists (select from unwash.push_subscriptions where user_id = ${userId}) as active
      from (select ${day.serverNow}::timestamptz at time zone ${day.timezone} as local) as clock
    )
    insert into unwash.reminder_settings as saved
      (user_id, minute_of_day, last_opened_at, last_reminder_date)
    select ${userId}, ${minute}, now, case when passed then day end from today
    on conflict (user_id) do update set
      minute_of_day = excluded.minute_of_day,
      last_opened_at = excluded.last_opened_at,
      last_reminder_date = case
        when saved.minute_of_day = excluded.minute_of_day and (select active from today)
          then saved.last_reminder_date
        else coalesce(excluded.last_reminder_date, saved.last_reminder_date)
      end
  `);
}

export function enableDevice(
  database: NodePgDatabase,
  userId: string,
  { minuteOfDay: minute, subscription }: z.infer<typeof enableDeviceInput>,
  clock?: () => Date,
) {
  return database.transaction(async (tx) => {
    await saveTime(tx, userId, minute, clock);
    // An address belongs to one browser. The newest account to use it owns it.
    await tx.execute(sql`
      insert into unwash.push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
      values (${v7()}, ${userId}, ${subscription.endpoint},
        ${subscription.keys.p256dh}, ${subscription.keys.auth}, clock_timestamp())
      on conflict (endpoint) do update set user_id = excluded.user_id,
        p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at
    `);
    await tx.execute(sql`
      delete from unwash.push_subscriptions where id in (
        select id from unwash.push_subscriptions where user_id = ${userId}
        order by created_at desc, id desc offset ${maxDevices}
      )
    `);
    return { minuteOfDay: minute };
  });
}

export function setReminderTime(
  database: NodePgDatabase,
  userId: string,
  { minuteOfDay: minute }: z.infer<typeof reminderTimeInput>,
  clock?: () => Date,
) {
  return database.transaction(async (tx) => {
    await saveTime(tx, userId, minute, clock);
    return { minuteOfDay: minute };
  });
}

export async function disableDevice(
  database: NodePgDatabase,
  userId: string,
  { endpoint }: z.infer<typeof disableDeviceInput>,
) {
  await database.execute(sql`
    delete from unwash.push_subscriptions
    where user_id = ${userId} and endpoint = ${endpoint}
  `);
}

/** Keeps reminders going. They pause for learners who stop opening Unwash. */
export async function recordOpen(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  const now = clock
    ? sql`${clock().toISOString()}::timestamptz`
    : sql`clock_timestamp()`;
  await database.execute(sql`
    update unwash.reminder_settings set last_opened_at = ${now}
    where user_id = ${userId} and last_opened_at < ${now} - interval '1 hour'
  `);
}
