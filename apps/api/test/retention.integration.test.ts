import { v7 } from 'uuid';
import { describe, expect, it } from 'vitest';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { runRetention } from '../scripts/retention';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

describe.runIf(Boolean(testDatabaseUrl))('operator retention pass', () => {
  it('bounds cleanup for inactive users, skips locks, and compacts only snapshotted operational events', async () => {
    const db = await disposableDatabase();
    try {
      await runMigrations(db.connection, await loadMigrations());
      await seedFoundation(db.pool);
      const inactive = fixture.learner;
      const oldPass = v7();
      const recentPass = v7();
      await db.pool.query(
        `
        insert into unwash.practice_attempts
          (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
        select $1::uuid, $2::uuid, n, $3::uuid, 'han-8eca', 'today', 'missed', now() - interval '36 days'
          from generate_series(1, 1001) n
        union all select $1::uuid, $4::uuid, 1, $3::uuid, 'han-8eca', 'today', 'got_it', now() - interval '34 days'
      `,
        [inactive, oldPass, fixture.simplified, recentPass],
      );
      await db.pool.query(
        `
        insert into unwash.practice_decisions (user_id, pass_id, track_id, character_id, choice, occurred_at)
        values ($1, $2, $3, 'han-8eca', 'keep_practicing', now() - interval '36 days'),
          ($1, $4, $3, 'han-8eca', 'send_back', now() - interval '34 days')
      `,
        [inactive, oldPass, fixture.simplified, recentPass],
      );
      const expired = v7({ msecs: Date.now() - 3 * 86_400_000 });
      const replayable = v7();
      for (const operation of [expired, replayable]) {
        await db.pool.query(
          `
          insert into unwash.operation_idempotency
            (user_id, operation_id, operation_name, input_hash, result, created_at, expires_at)
          select $1, $2, 'test.retention.v1', decode(repeat('00', 32), 'hex'), '{}',
            ts, ts + interval '48 hours'
          from (select to_timestamp(('x' || substr($2::uuid::text, 1, 8) ||
            substr($2::uuid::text, 10, 4))::bit(48)::bigint / 1000.0) as ts) issued
        `,
          [inactive, operation],
        );
      }

      const saved = v7();
      const unsaved = v7();
      const unfinished = v7();
      const recent = v7();
      for (const [id, back, complete] of [
        [saved, 112, true],
        [unsaved, 105, true],
        [unfinished, 111, false],
        [recent, 7, true],
      ] as const) {
        await db.pool.query(
          `
          insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at, completed_at)
          select $1, $2, day, 'UTC', $3, $4, day::timestamp at time zone 'UTC',
            case when $6 then (day::timestamp at time zone 'UTC') + interval '10 minutes' end
          from (select date_trunc('week', now() at time zone 'UTC')::date - $5::int as day) date
        `,
          [
            id,
            inactive,
            fixture.simplified,
            fixture.simplifiedRelease,
            back,
            complete,
          ],
        );
      }
      await db.pool.query(
        `
        insert into unwash.weekly_reports (user_id, week_start, schema_version, report)
        select user_id, local_date, 1, '{"daysPracticed":1,"charactersLearned":1}'
        from unwash.lesson_instances where id in ($1, $2)
      `,
        [saved, recent],
      );
      await db.pool.query(
        `
        insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
        select id, 'han-8eca', 'character_assigned', assigned_at
        from unwash.lesson_instances where user_id = $1
        union all select id, null, 'lesson_completed', completed_at
        from unwash.lesson_instances where user_id = $1 and completed_at is not null
        union all select id, 'han-8eca', 'character_learned', completed_at
        from unwash.lesson_instances where user_id = $1 and completed_at is not null
      `,
        [inactive],
      );
      await db.pool.query(
        `insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
         select id, 'han-4e86', 'character_assigned', assigned_at + interval '7 days'
         from unwash.lesson_instances where id = $1`,
        [saved],
      );
      const reports = (
        await db.pool.query(
          'select * from unwash.weekly_reports order by week_start',
        )
      ).rows;
      const counts = async (apply = false) =>
        Object.fromEntries(
          (await runRetention(db.pool, apply)).map(({ table, count }) => [
            table,
            count,
          ]),
        );
      const firstBatch = {
        operation_idempotency: 1,
        practice_attempts: 1000,
        practice_decisions: 1,
        learning_events: 2,
      };
      expect(await counts()).toEqual(firstBatch);
      expect(await counts()).toEqual(firstBatch);
      const lock = await db.pool.connect();
      try {
        await lock.query('begin');
        await lock.query(
          'select from unwash.practice_attempts where pass_id = $1 and position = 1 for update',
          [oldPass],
        );
        expect(await counts(true)).toEqual(firstBatch);
      } finally {
        await lock.query('rollback');
        lock.release();
      }
      expect(await counts(true)).toEqual({
        ...firstBatch,
        operation_idempotency: 0,
        practice_attempts: 1,
        practice_decisions: 0,
        learning_events: 0,
      });
      expect(Object.values(await counts(true))).toEqual([0, 0, 0, 0]);
      expect(
        (
          await db.pool.query(
            'select operation_id from unwash.operation_idempotency',
          )
        ).rows,
      ).toEqual([{ operation_id: replayable }]);
      for (const table of ['practice_attempts', 'practice_decisions'])
        expect(
          (await db.pool.query(`select pass_id from unwash.${table}`)).rows,
        ).toEqual([{ pass_id: recentPass }]);
      expect(
        (
          await db.pool.query(
            'select kind from unwash.learning_events where lesson_id = $1 order by kind',
            [saved],
          )
        ).rows,
      ).toEqual([
        { kind: 'character_assigned' },
        { kind: 'character_learned' },
      ]);
      for (const id of [unsaved, unfinished, recent])
        expect(
          (
            await db.pool.query(
              "select from unwash.learning_events where lesson_id = $1 and kind = 'character_assigned'",
              [id],
            )
          ).rowCount,
        ).toBe(1);
      expect(
        (
          await db.pool.query(
            'select * from unwash.weekly_reports order by week_start',
          )
        ).rows,
      ).toEqual(reports);
    } finally {
      await db.close();
    }
  });
});
