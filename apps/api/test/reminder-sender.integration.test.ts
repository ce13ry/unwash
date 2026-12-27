import { v7 } from 'uuid';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { PushMessage, PushSender } from '../src/push';
import { sendDueReminders } from '../src/reminder-sender';
import { enableDevice, recordOpen, setReminderTime } from '../src/reminders';
import { fixture, testDatabaseUrl } from './database-fixtures';
import { at, reminderDatabase } from './reminder-fixtures';

const lesson = {
  title: 'Daily lesson',
  body: "Don't forget your daily lesson.",
};
const sunday = {
  title: 'Sunday review',
  body: "Don't forget your Sunday review.",
};
// Los Angeles is UTC-8 until 2026-03-08 and UTC-7 after it.
const tuesday = (time: string) =>
  at(new Date(`2026-03-03T${time}:00-08:00`).toISOString());

describe.runIf(Boolean(testDatabaseUrl))('Daily reminder sending', () => {
  let fixtures: Awaited<ReturnType<typeof reminderDatabase>>;
  let count = 0;

  async function learner({
    name = 'user_sender_' + (count += 1),
    minuteOfDay = 1020,
    devices = [name],
    enabled = '2026-03-02T08:00:00-08:00',
  }: {
    name?: string;
    minuteOfDay?: number;
    devices?: string[];
    enabled?: string;
  } = {}) {
    const id = await fixtures.seedLearner(name);
    for (const device of devices)
      await enableDevice(
        fixtures.database,
        id,
        {
          minuteOfDay,
          subscription: {
            endpoint: 'https://fcm.googleapis.com/' + device,
            keys: { p256dh: 'key', auth: 'auth' },
          },
        },
        at(enabled),
      );
    return id;
  }

  const seedLesson = (id: string, localDate: string, completed: boolean) =>
    fixtures.pool.query(
      `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at, completed_at, current_section, checkpoint_revision)
       values ($1, $2, $3, 'America/Los_Angeles', $4, $5, $6, $7, 'read', $8)`,
      [
        v7(),
        id,
        localDate,
        fixture.simplified,
        fixtures.releaseId,
        localDate + 'T17:00Z',
        completed ? localDate + 'T18:00Z' : null,
        v7(),
      ],
    );

  async function run(
    clock: () => Date,
    respond: PushSender = async () => 'sent',
  ) {
    const sent: { device: string; message: PushMessage }[] = [];
    const counts = await sendDueReminders(
      fixtures.database,
      async (target, message) => {
        sent.push({ device: target.endpoint.split('/').at(-1)!, message });
        return respond(target, message);
      },
      clock,
    );
    return { sent, counts };
  }
  const messages = async (clock: () => Date) =>
    (await run(clock)).sent.map(({ message }) => message);

  beforeAll(async () => {
    fixtures = await reminderDatabase();
  });
  afterEach(() => fixtures.pool.query('delete from unwash.reminder_settings'));
  afterAll(() => fixtures?.close());

  it('reminds once about a lesson that is not started', async () => {
    await learner({ name: 'not-started' });
    expect(await run(tuesday('17:05'))).toEqual({
      sent: [{ device: 'not-started', message: lesson }],
      counts: { claimed: 1, sent: 1, gone: 0, failed: 0 },
    });
    expect(await messages(tuesday('17:15'))).toEqual([]);
  });

  const move = (id: string, minuteOfDay: number, clock: () => Date) =>
    setReminderTime(fixtures.database, id, { minuteOfDay }, clock);

  it('still reminds today when a passed time is moved later', async () => {
    const id = await learner({ enabled: '2026-03-03T18:00:00-08:00' });
    expect(await messages(tuesday('18:05'))).toEqual([]);
    await move(id, 1260, tuesday('18:10'));
    expect(await messages(tuesday('21:05'))).toEqual([lesson]);
  });

  it('does not remind twice when the time moves after a reminder', async () => {
    const id = await learner();
    expect(await messages(tuesday('17:05'))).toEqual([lesson]);
    await move(id, 1260, tuesday('17:10'));
    await move(id, 1020, tuesday('17:20'));
    await move(id, 1080, tuesday('17:30'));
    expect(await messages(tuesday('18:05'))).toEqual([]);
  });

  it('starts tomorrow when the time moves to one that has passed', async () => {
    const id = await learner({ minuteOfDay: 1260 });
    await move(id, 1020, tuesday('17:30'));
    expect(await messages(tuesday('17:35'))).toEqual([]);
    expect(await messages(at('2026-03-04T17:05:00-08:00'))).toEqual([lesson]);
  });

  it('reminds about a half-done lesson', async () => {
    await seedLesson(await learner(), '2026-03-03', false);
    expect(await messages(tuesday('17:05'))).toEqual([lesson]);
  });

  it('stays silent after the lesson is completed', async () => {
    await seedLesson(await learner(), '2026-03-03', true);
    expect(await messages(tuesday('17:05'))).toEqual([]);
  });

  it("ignores yesterday's completed lesson", async () => {
    await seedLesson(await learner(), '2026-03-02', true);
    expect(await messages(tuesday('17:05'))).toEqual([lesson]);
  });

  it('uses the Sunday wording until the report is saved', async () => {
    const sundayEvening = at('2026-03-08T17:05:00-07:00');
    const open = { enabled: '2026-03-07T08:00:00-08:00' };
    await learner(open);
    expect(await messages(sundayEvening)).toEqual([sunday]);
    const finished = await learner(open);
    await fixtures.pool.query(
      `insert into unwash.weekly_reports (user_id, week_start, schema_version, report)
       values ($1, '2026-03-02', 2, $2)`,
      [
        finished,
        {
          daysPracticed: 0,
          charactersLearned: 0,
          charactersReviewed: 0,
          charactersSentBack: 0,
          milestonesReached: [],
          progress: null,
        },
      ],
    );
    expect(await messages(sundayEvening)).toEqual([]);
  });

  it('stays silent when every character is learned', async () => {
    const id = await learner();
    await fixtures.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [id, fixture.simplified, fixtures.characterIds],
    );
    expect(await messages(tuesday('17:05'))).toEqual([]);
  });

  it.each([
    ['16:59', 0],
    ['17:00', 1],
    ['18:59', 1],
    ['19:00', 0],
  ])('at %s sends %i', async (time, expected) => {
    await learner();
    expect(await messages(tuesday(time))).toHaveLength(expected);
  });

  it('sends once when two runs overlap', async () => {
    await learner();
    const runs = await Promise.all([
      messages(tuesday('17:05')),
      messages(tuesday('17:05')),
    ]);
    expect(runs.flat()).toEqual([lesson]);
  });

  it('pauses after 7 days away and resumes', async () => {
    const id = await learner({ enabled: '2026-02-24T17:04:00-08:00' });
    // Enabled after 5 PM on the 24th, so this is 7 days and 1 minute later.
    expect(await messages(tuesday('17:05'))).toEqual([]);
    await recordOpen(fixtures.database, id, tuesday('17:06'));
    expect(await messages(tuesday('17:15'))).toEqual([lesson]);
  });

  it('follows a time zone change when it takes effect', async () => {
    const id = await learner();
    await fixtures.pool.query(
      `insert into unwash.learning_timezone_changes (user_id, id, timezone, saved_at, effective_at, prior_date, next_date)
       values ($1, $2, 'America/New_York', '2026-03-03T20:00Z', '2026-03-04T08:00Z', '2026-03-03', '2026-03-04')`,
      [id, v7()],
    );
    // 5:05 PM in New York is too early on Tuesday and right on Wednesday.
    expect(await messages(at('2026-03-03T22:05Z'))).toEqual([]);
    expect(await messages(at('2026-03-04T01:05Z'))).toEqual([lesson]);
    expect(await messages(at('2026-03-04T22:05Z'))).toEqual([lesson]);
  });

  it('sends once across both daylight saving changes', async () => {
    // 2:30 AM does not exist on 2026-03-08, and 1:30 AM happens twice on 2026-11-01.
    await learner({
      minuteOfDay: 150,
      enabled: '2026-03-07T08:00:00-08:00',
    });
    expect(await messages(at('2026-03-08T09:45Z'))).toEqual([]);
    expect(await messages(at('2026-03-08T10:00Z'))).toEqual([sunday]);
    expect(await messages(at('2026-03-08T10:30Z'))).toEqual([]);
    await fixtures.pool.query('delete from unwash.reminder_settings');
    await learner({ minuteOfDay: 90, enabled: '2026-10-31T08:00:00-07:00' });
    expect(await messages(at('2026-11-01T08:30Z'))).toEqual([sunday]);
    expect(await messages(at('2026-11-01T09:30Z'))).toEqual([]);
  });

  it('reaches every device and removes the ones that are gone', async () => {
    const id = await learner({ devices: ['kept', 'gone'] });
    const { sent, counts } = await run(tuesday('17:05'), async (target) =>
      target.endpoint.endsWith('gone') ? 'gone' : 'sent',
    );
    expect(sent.map(({ device }) => device).sort()).toEqual(['gone', 'kept']);
    expect(counts).toEqual({ claimed: 1, sent: 1, gone: 1, failed: 0 });
    const { rows } = await fixtures.pool.query(
      'select endpoint from unwash.push_subscriptions where user_id = $1',
      [id],
    );
    expect(rows).toEqual([{ endpoint: 'https://fcm.googleapis.com/kept' }]);
  });

  it('continues past a broken learner and a failing send', async () => {
    const broken = await learner({ devices: ['broken'] });
    await fixtures.pool.query(
      'delete from unwash.learning_profiles where user_id = $1',
      [broken],
    );
    await learner({ devices: ['throws'] });
    await learner({ devices: ['works'] });
    const { sent, counts } = await run(tuesday('17:05'), async (target) => {
      if (target.endpoint.endsWith('throws')) throw new Error('push');
      return 'sent';
    });
    expect(sent.map(({ device }) => device).sort()).toEqual([
      'throws',
      'works',
    ]);
    expect(counts).toEqual({ claimed: 2, sent: 1, gone: 0, failed: 2 });
  });

  it('skips deleted accounts', async () => {
    const id = await learner();
    await fixtures.pool.query(
      'update unwash.users set deleted_at = clock_timestamp() where id = $1',
      [id],
    );
    expect(await messages(tuesday('17:05'))).toEqual([]);
  });
});
