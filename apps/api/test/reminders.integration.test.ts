import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import {
  disableDevice,
  enableDevice,
  getDevice,
  pushEndpoint,
  recordOpen,
  setReminderTime,
} from '../src/reminders';
import { testDatabaseUrl } from './database-fixtures';
import { at, reminderDatabase } from './reminder-fixtures';

const endpoint = (name: string) =>
  'https://fcm.googleapis.com/fcm/send/' + name;
const subscription = (name: string) => ({
  endpoint: endpoint(name),
  keys: { p256dh: 'p256dh-' + name, auth: 'auth-' + name },
});
// Tuesday 2026-03-03 in Los Angeles.
const fourPm = at('2026-03-04T00:00Z');
const fivePast5 = at('2026-03-04T01:05Z');
const sixPm = at('2026-03-04T02:00Z');

it.each([
  'https://fcm.googleapis.com/fcm/send/a',
  'https://updates.push.services.mozilla.com/wpush/v2/a',
  'https://web.push.apple.com/a',
  'https://wns2-by3p.notify.windows.com/w/?token=a',
])('accepts the browser push address %s', (value) => {
  expect(pushEndpoint.safeParse(value).success).toBe(true);
});

it.each([
  'http://fcm.googleapis.com/x',
  'https://127.0.0.1/x',
  'https://fcm.googleapis.com.evil.test/x',
  'https://evilnotify.windows.com/x',
  'https://user@fcm.googleapis.com/x',
  'https://fcm.googleapis.com:8443/x',
  'https://fcm.googleapis.com/' + 'x'.repeat(2048),
  'not a url',
])('rejects the unsafe address %s', (value) => {
  expect(pushEndpoint.safeParse(value).success).toBe(false);
});

describe.runIf(Boolean(testDatabaseUrl))('Daily reminder settings', () => {
  let fixtures: Awaited<ReturnType<typeof reminderDatabase>>;
  let database: (typeof fixtures)['database'];

  const settings = async (learner: string) =>
    (
      await fixtures.pool.query<{
        minute: number;
        opened: Date;
        reminded: string | null;
        skipped: string | null;
      }>(
        `select minute_of_day as minute, last_opened_at as opened, last_reminder_date::text as reminded, skipped_date::text as skipped
         from unwash.reminder_settings where user_id = $1`,
        [learner],
      )
    ).rows;
  const devices = async (learner: string) =>
    (
      await fixtures.pool.query<{ endpoint: string }>(
        'select endpoint from unwash.push_subscriptions where user_id = $1 order by created_at, id',
        [learner],
      )
    ).rows.map((row) => row.endpoint);
  const enable = (
    learner: string,
    name: string,
    clock = fourPm,
    minuteOfDay = 1020,
  ) =>
    enableDevice(
      database,
      learner,
      { minuteOfDay, subscription: subscription(name) },
      clock,
    );

  beforeAll(async () => {
    fixtures = await reminderDatabase();
    database = fixtures.database;
  });
  afterAll(() => fixtures?.close());

  it('starts off at 5 PM without saving anything', async () => {
    const learner = await fixtures.seedLearner('user_reminder_off');
    expect(
      await getDevice(database, learner, { endpoint: null }, 'key'),
    ).toEqual({ minuteOfDay: 1020, enabled: false, publicKey: 'key' });
    expect(await settings(learner)).toEqual([]);
  });

  it('enables each device and keeps one time per account', async () => {
    const learner = await fixtures.seedLearner('user_reminder_devices');
    await enable(learner, 'phone');
    await enable(learner, 'laptop', fourPm, 1140);
    await enable(learner, 'laptop', fourPm, 1140);
    expect(await devices(learner)).toHaveLength(2);
    for (const name of ['phone', 'laptop'])
      expect(
        await getDevice(database, learner, { endpoint: endpoint(name) }, null),
      ).toEqual({ minuteOfDay: 1140, enabled: true, publicKey: null });
    await disableDevice(database, learner, { endpoint: endpoint('phone') });
    expect(await devices(learner)).toEqual([endpoint('laptop')]);
  });

  it('moves a shared device to the newest account', async () => {
    const first = await fixtures.seedLearner('user_reminder_shared_a');
    const second = await fixtures.seedLearner('user_reminder_shared_b');
    await enable(first, 'shared');
    await enable(second, 'shared');
    expect(await devices(first)).toEqual([]);
    expect(await devices(second)).toEqual([endpoint('shared')]);
    await disableDevice(database, first, { endpoint: endpoint('shared') });
    expect(await devices(second)).toEqual([endpoint('shared')]);
    expect(
      await getDevice(database, first, { endpoint: endpoint('shared') }, null),
    ).toMatchObject({ enabled: false });
  });

  it('starts tomorrow when the chosen time has already passed today', async () => {
    const late = await fixtures.seedLearner('user_reminder_late');
    await enable(late, 'late', sixPm);
    expect((await settings(late))[0]).toMatchObject({
      reminded: null,
      skipped: '2026-03-03',
    });

    const early = await fixtures.seedLearner('user_reminder_early');
    await enable(early, 'early', fourPm, 1140);
    expect((await settings(early))[0]!.skipped).toBeNull();
    await setReminderTime(database, early, { minuteOfDay: 1140 }, sixPm);
    expect((await settings(early))[0]!.skipped).toBeNull();
    await setReminderTime(database, early, { minuteOfDay: 1020 }, sixPm);
    expect((await settings(early))[0]).toMatchObject({
      minute: 1020,
      skipped: '2026-03-03',
    });
  });

  it("keeps today's reminder when a second device is added", async () => {
    const learner = await fixtures.seedLearner('user_reminder_second');
    await enable(learner, 'second-a');
    await enable(learner, 'second-b', fivePast5);
    expect((await settings(learner))[0]!.skipped).toBeNull();
  });

  it('removes the oldest device after ten', async () => {
    const learner = await fixtures.seedLearner('user_reminder_many');
    for (let index = 0; index < 11; index += 1)
      await enable(learner, 'many-' + index);
    const kept = await devices(learner);
    expect(kept).toHaveLength(10);
    expect(kept).not.toContain(endpoint('many-0'));
    expect(kept).toContain(endpoint('many-10'));
  });

  it('needs a time zone', async () => {
    const learner = await fixtures.seedLearner('user_reminder_zone', null);
    await expect(enable(learner, 'zone')).rejects.toThrow('TIMEZONE_REQUIRED');
    expect(await devices(learner)).toEqual([]);
  });

  it('records opens at most hourly and only for learners with settings', async () => {
    const learner = await fixtures.seedLearner('user_reminder_open');
    await recordOpen(database, learner, at('2026-03-03T10:00Z'));
    expect(await settings(learner)).toEqual([]);
    await enable(learner, 'open', at('2026-03-03T10:00Z'));
    const opened = async (time: string) => {
      await recordOpen(database, learner, at(time));
      return (await settings(learner))[0]!.opened.toISOString();
    };
    expect(await opened('2026-03-03T10:30Z')).toBe('2026-03-03T10:00:00.000Z');
    expect(await opened('2026-03-03T11:01Z')).toBe('2026-03-03T11:01:00.000Z');
  });

  it('serves the signed-in learner and records Home opens', async () => {
    const subject = 'user_reminder_api';
    const learner = await fixtures.seedLearner(subject);
    let now = '2026-03-04T00:00Z';
    const app = createApp({
      database: () => database,
      clock: () => new Date(now),
      verifyAuth: async (request) => {
        const auth = request.headers.get('authorization');
        return auth ? { subject: auth } : null;
      },
    });
    const call = (
      procedure: string,
      input?: object,
      auth: string | null = subject,
      bindings: object = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' },
    ) =>
      app.request(
        '/api/trpc/' + procedure,
        {
          ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
          headers: {
            ...(auth ? { authorization: auth } : {}),
            'content-type': 'application/json',
          },
        },
        {
          APP_ENV: 'local',
          CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
          CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
          CLERK_SECRET_KEY: 'sk_test_fixture',
          DATABASE_URL: 'postgresql://fixture.invalid/unwash',
          ...bindings,
        },
      );
    const data = async (response: Response) =>
      ((await response.json()) as { result: { data: unknown } }).result.data;
    const input = { minuteOfDay: 1020, subscription: subscription('api') };

    expect((await call('reminders.enable', input, null)).status).toBe(401);
    for (const minuteOfDay of [1021, 1410, -15])
      expect(
        (await call('reminders.enable', { ...input, minuteOfDay })).status,
      ).toBe(400);
    expect((await call('reminders.enable', input)).status).toBe(200);
    const state = { endpoint: endpoint('api') };
    expect(await data(await call('reminders.getDevice', state))).toEqual({
      minuteOfDay: 1020,
      enabled: true,
      publicKey: 'pub',
    });
    // One key alone cannot send anything.
    expect(
      await data(
        await call('reminders.getDevice', state, subject, {
          VAPID_PUBLIC_KEY: 'pub',
        }),
      ),
    ).toMatchObject({ publicKey: null });
    expect(
      await data(await call('reminders.setTime', { minuteOfDay: 1140 })),
    ).toEqual({ minuteOfDay: 1140 });

    now = '2026-03-05T00:00Z';
    expect((await call('home.getDashboard')).status).toBe(200);
    expect((await settings(learner))[0]!.opened.toISOString()).toBe(
      '2026-03-05T00:00:00.000Z',
    );
    expect((await call('reminders.disable', state)).status).toBe(200);
    expect(await devices(learner)).toEqual([]);
  });

  it('gives the runtime role no way to delete settings', async () => {
    await expect(
      database.execute('delete from unwash.reminder_settings'),
    ).rejects.toThrow();
  });
});
