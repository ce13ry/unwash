import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearPastAnswers } from '../src/past-answers';
import { fixture, testDatabaseUrl } from './database-fixtures';
import { at, reminderDatabase } from './reminder-fixtures';

describe.runIf(Boolean(testDatabaseUrl))('Past flashcard answers', () => {
  let fixtures: Awaited<ReturnType<typeof reminderDatabase>>;

  async function answer(learner: string, occurredAt: string) {
    const values = [learner, fixture.simplified, occurredAt];
    await fixtures.pool.query(
      `insert into unwash.practice_attempts (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
       values ($1, gen_random_uuid(), 1, $2, 'han-8eca', 'today', 'missed', $3)`,
      values,
    );
    await fixtures.pool.query(
      `insert into unwash.practice_decisions (user_id, pass_id, track_id, character_id, choice, occurred_at)
       values ($1, gen_random_uuid(), $2, 'han-8eca', 'keep_practicing', $3)`,
      values,
    );
  }
  const kept = async (learner: string) => {
    const counts = [];
    for (const table of ['practice_attempts', 'practice_decisions'])
      counts.push(
        (
          await fixtures.pool.query(
            `select from unwash.${table} where user_id = $1`,
            [learner],
          )
        ).rowCount,
      );
    return counts;
  };

  beforeAll(async () => {
    fixtures = await reminderDatabase();
  });
  afterAll(() => fixtures?.close());

  it('clears each learner’s answers after their own Sunday night', async () => {
    const tokyo = await fixtures.seedLearner('answers-tokyo', 'Asia/Tokyo');
    const angeles = await fixtures.seedLearner('answers-angeles');
    for (const learner of [tokyo, angeles])
      await answer(learner, '2026-03-04T12:00:00Z');
    const clear = (instant: string) =>
      clearPastAnswers(fixtures.database, at(instant));

    // Sunday 11:59 PM, then midnight, in Tokyo.
    expect(await clear('2026-03-08T14:59:00Z')).toBe(0);
    expect(await clear('2026-03-08T15:00:00Z')).toBe(2);
    expect(await kept(tokyo)).toEqual([0, 0]);
    expect(await kept(angeles)).toEqual([1, 1]);

    // Midnight in Los Angeles, after its clocks changed that Sunday.
    await answer(angeles, '2026-03-09T07:00:00Z');
    expect(await clear('2026-03-09T06:59:00Z')).toBe(0);
    expect(await clear('2026-03-09T07:00:00Z')).toBe(2);
    expect(await kept(angeles)).toEqual([1, 1]);
  });

  it('uses the learner’s new timezone after they change it', async () => {
    const learner = await fixtures.seedLearner('answers-moved', 'Asia/Tokyo');
    await fixtures.pool.query(
      `insert into unwash.learning_timezone_changes (user_id, id, timezone, saved_at, effective_at, prior_date, next_date)
       values ($1, $2, 'America/Los_Angeles', '2026-03-02T20:00Z', '2026-03-03T15:00Z', '2026-03-03', '2026-03-04')`,
      [learner, v7()],
    );
    await answer(learner, '2026-03-04T12:00:00Z');
    // Already Monday in Tokyo, but Sunday in Los Angeles.
    expect(
      await clearPastAnswers(fixtures.database, at('2026-03-08T20:00:00Z')),
    ).toBe(0);
    expect(
      await clearPastAnswers(fixtures.database, at('2026-03-09T07:00:00Z')),
    ).toBe(2);
    expect(await kept(learner)).toEqual([0, 0]);
  });
});
