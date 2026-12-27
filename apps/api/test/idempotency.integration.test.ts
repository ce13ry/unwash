import { setTimeout } from 'node:timers/promises';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { v7 } from 'uuid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { applyOperation } from '../src/database/idempotency';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const parseResult = z.object({ size: z.number() }).parse;
const windowMs = 48 * 60 * 60 * 1000;

function barrier() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe.runIf(Boolean(testDatabaseUrl))(
  'transactional operation receipts',
  () => {
    let db: Awaited<ReturnType<typeof disposableDatabase>> | undefined;

    beforeEach(async () => {
      db = await disposableDatabase();
      await runMigrations(db.connection, await loadMigrations());
      await seedFoundation(db.pool);
    });
    afterEach(async () => {
      await db?.close();
      db = undefined;
    });

    function command(operationId: string, userId: string = fixture.learner) {
      const database = drizzle(db!.pool);
      return {
        database,
        operation: {
          operationId,
          userId,
          name: 'profile.increase.v1',
          input: { increaseBy: 1, source: 'fixture' },
          parseResult,
          async apply(
            tx: Parameters<Parameters<typeof database.transaction>[0]>[0],
          ) {
            const result = await tx.execute<{ size: number }>(sql`
            update unwash.learning_profiles
            set daily_bundle_size = daily_bundle_size + 1, updated_at = clock_timestamp()
            where user_id = ${userId} returning daily_bundle_size as size
          `);
            return parseResult(result.rows[0]);
          },
        },
      };
    }

    async function databaseNow() {
      const {
        rows: [clock],
      } = await db!.pool.query<{ ms: number }>(
        'select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as ms',
      );
      return clock!.ms;
    }

    async function waitForClaimConflict() {
      for (let attempt = 0; attempt < 200; attempt++) {
        const {
          rows: [lock],
        } = await db!.pool.query<{ waiting: boolean }>(`
        select exists (
          select from pg_stat_activity where datname = current_database()
            and wait_event_type = 'Lock' and query like '%insert into unwash.operation_idempotency%'
        ) as waiting
      `);
        if (lock?.waiting) return;
        await setTimeout(10);
      }
      throw new Error('Retry did not contend on the operation key.');
    }

    it('replays a lost response and rejects a changed input or operation name', async () => {
      const afterCommit = vi.fn();
      const { database, operation } = command(
        v7({ msecs: await databaseNow() }),
      );
      await expect(
        applyOperation(database, operation, afterCommit),
      ).resolves.toEqual({
        size: 6,
      });
      const reordered = {
        ...operation,
        input: { source: 'fixture', increaseBy: 1 },
      };
      await expect(
        applyOperation(database, reordered, afterCommit),
      ).resolves.toEqual({
        size: 6,
      });
      expect(afterCommit).toHaveBeenCalledExactlyOnceWith({ size: 6 });
      for (const conflict of [
        { ...operation, input: { increaseBy: 2, source: 'fixture' } },
        { ...operation, name: 'profile.other.v1' },
      ]) {
        await expect(applyOperation(database, conflict)).rejects.toMatchObject({
          code: 'OPERATION_ID_CONFLICT',
        });
      }
      const other = command(operation.operationId, fixture.otherLearner);
      await expect(
        applyOperation(other.database, other.operation),
      ).resolves.toEqual({ size: 6 });
      await expect(
        db!.pool.query(
          'select result from unwash.operation_idempotency order by user_id',
        ),
      ).resolves.toMatchObject({
        rows: [{ result: { size: 6 } }, { result: { size: 6 } }],
      });
    });

    it('rolls back both the write and receipt when an operation fails', async () => {
      const afterCommit = vi.fn();
      const issuedAt = await databaseNow();
      const { database, operation } = command(v7({ msecs: issuedAt }));
      await expect(
        db!.pool.query(
          `
        insert into unwash.operation_idempotency
          (user_id, operation_id, operation_name, input_hash, expires_at)
        values ($1, $2, $3, decode(repeat('00', 32), 'hex'), $4)
      `,
          [
            operation.userId,
            operation.operationId,
            operation.name,
            new Date(issuedAt + windowMs),
          ],
        ),
      ).rejects.toMatchObject({
        code: '23514',
        message: 'Operation receipt is missing a result',
      });
      await expect(
        applyOperation(
          database,
          {
            ...operation,
            async apply(tx) {
              await operation.apply(tx);
              throw new Error('fixture failure after write');
            },
          },
          afterCommit,
        ),
      ).rejects.toThrow('fixture failure after write');
      expect(afterCommit).not.toHaveBeenCalled();
      await expect(
        db!.pool.query('select * from unwash.operation_idempotency'),
      ).resolves.toMatchObject({ rowCount: 0 });
      await expect(applyOperation(database, operation)).resolves.toEqual({
        size: 6,
      });
    });

    it.each([false, true])(
      'serializes simultaneous retries (conflicting input: %s)',
      async (conflict) => {
        const { database, operation } = command(
          v7({ msecs: await databaseNow() }),
        );
        const claimed = barrier();
        const release = barrier();
        const first = applyOperation(database, {
          ...operation,
          async apply(tx) {
            claimed.resolve();
            await release.promise;
            return operation.apply(tx);
          },
        });
        const second = Promise.race([claimed.promise, first]).then(() =>
          applyOperation(
            database,
            conflict ? { ...operation, input: { increaseBy: 2 } } : operation,
          ),
        );
        const settled = Promise.allSettled([first, second]);
        try {
          await waitForClaimConflict();
        } finally {
          release.resolve();
          await settled;
        }
        const results = await settled;
        expect(results[0]).toEqual({ status: 'fulfilled', value: { size: 6 } });
        expect(results[1]).toMatchObject(
          conflict
            ? { status: 'rejected', reason: { code: 'OPERATION_ID_CONFLICT' } }
            : { status: 'fulfilled', value: { size: 6 } },
        );
        await expect(
          db!.pool.query('select * from unwash.operation_idempotency'),
        ).resolves.toMatchObject({ rowCount: 1 });
      },
    );

    it('rejects expired or future keys and keeps live receipts during cleanup', async () => {
      const now = await databaseNow();
      const live = command(v7({ msecs: now }));
      const expiredAt = now - 60_000;
      const expired = command(v7({ msecs: expiredAt - windowMs }));
      const stale = expired.operation.operationId;
      await expect(
        applyOperation(live.database, live.operation),
      ).resolves.toEqual({ size: 6 });
      await db!.pool.query(
        `
      insert into unwash.operation_idempotency values
        ($1, $2, 'profile.increase.v1', decode(repeat('00', 32), 'hex'), '{"size":6}', $3, $4)
    `,
        [
          fixture.learner,
          stale,
          new Date(expiredAt - windowMs),
          new Date(expiredAt),
        ],
      );
      await expect(
        db!.pool.query(
          'delete from unwash.operation_idempotency where expires_at <= clock_timestamp() returning operation_id',
        ),
      ).resolves.toMatchObject({
        rows: [{ operation_id: stale }],
      });
      await expect(
        applyOperation(expired.database, expired.operation),
      ).rejects.toMatchObject({ code: 'OPERATION_ID_EXPIRED' });
      const future = command(v7({ msecs: now + 6 * 60_000 }));
      await expect(
        applyOperation(future.database, future.operation),
      ).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
      await expect(
        applyOperation(live.database, live.operation),
      ).resolves.toEqual({ size: 6 });
    });

    it('checks expiration again when a concurrent winner rolls back', async () => {
      const expiry = (await databaseNow()) + 1200;
      const { database, operation } = command(v7({ msecs: expiry - windowMs }));
      const release = barrier();
      const claimed = barrier();
      const first = applyOperation(database, {
        ...operation,
        async apply(tx) {
          await operation.apply(tx);
          claimed.resolve();
          await release.promise;
          throw new Error('fixture rollback');
        },
      });
      const second = Promise.race([claimed.promise, first]).then(() =>
        applyOperation(database, operation),
      );
      const settled = Promise.allSettled([first, second]);
      try {
        await waitForClaimConflict();
        await db!.pool.query(
          'select pg_sleep(greatest(0, $1::float8 / 1000 - extract(epoch from clock_timestamp())) + 0.01)',
          [expiry],
        );
        await db!.pool.query(
          'delete from unwash.operation_idempotency where expires_at <= clock_timestamp()',
        );
      } finally {
        release.resolve();
        await settled;
      }
      const results = await settled;
      expect(results[0]).toMatchObject({
        status: 'rejected',
        reason: { message: 'fixture rollback' },
      });
      expect(results[1]).toMatchObject({
        status: 'rejected',
        reason: { code: 'OPERATION_ID_EXPIRED' },
      });
      await expect(
        db!.pool.query(
          'select daily_bundle_size from unwash.learning_profiles where user_id = $1',
          [fixture.learner],
        ),
      ).resolves.toMatchObject({ rows: [{ daily_bundle_size: 5 }] });
      await expect(
        db!.pool.query('select * from unwash.operation_idempotency'),
      ).resolves.toMatchObject({ rowCount: 0 });
    });
  },
);
