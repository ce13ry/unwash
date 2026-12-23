import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { createDatabasePing, withDatabase } from '../src/database/client';
import {
  runTransactionProbe,
  type TransactionProbeFixture,
} from '../src/database/probe';

const databaseUrl = process.env.DATABASE_URL ?? '';
const integration = describe.runIf(Boolean(databaseUrl));

async function loadFixture() {
  const fixturePath = fileURLToPath(
    new URL('../../../docs/fixtures/s01/database-probe.json', import.meta.url),
  );
  return JSON.parse(
    await readFile(fixturePath, 'utf8'),
  ) as TransactionProbeFixture;
}

// Every check opens real connections, which can be slow on a remote database.
integration('Postgres integration', { timeout: 30_000 }, () => {
  it('proves write/read and rollback through the runtime driver', async () => {
    const fixture = await loadFixture();
    const result = await withDatabase(databaseUrl, (database) =>
      runTransactionProbe(database, fixture),
    );

    expect(result).toEqual({
      rollbackCountAfterFailure: 0,
      rollbackFailedAsExpected: true,
      writeReadCount: 1,
    });
  });

  it('leaves no fixture rows behind', async () => {
    const fixture = await loadFixture();
    const remaining = await withDatabase(databaseUrl, async (database) => {
      const result = await database.execute<{ count: number }>(
        sql`select count(*)::int as count from s01_transaction_probe
            where marker in (${fixture.writeRead.marker}, ${fixture.rollback.marker})`,
      );
      return result.rows[0]?.count;
    });

    expect(remaining).toBe(0);
  });

  it('enables row level security on the probe table without policies', async () => {
    const state = await withDatabase(databaseUrl, async (database) => {
      const result = await database.execute<{
        enabled: boolean;
        policies: number;
      }>(
        sql`select c.relrowsecurity as enabled,
              (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
            from pg_class c where c.oid = 'public.s01_transaction_probe'::regclass`,
      );
      return result.rows[0];
    });

    expect(state).toEqual({ enabled: true, policies: 0 });
  });

  it('closes its connection after success and after failure', async () => {
    const backendIds: number[] = [];
    const recordBackend = async (
      database: Parameters<Parameters<typeof withDatabase>[1]>[0],
    ) => {
      const result = await database.execute<{ pid: number }>(
        sql`select pg_backend_pid() as pid`,
      );
      backendIds.push(result.rows[0]?.pid ?? -1);
    };

    await withDatabase(databaseUrl, recordBackend);
    await expect(
      withDatabase(databaseUrl, async (database) => {
        await recordBackend(database);
        throw new Error('deliberate failure');
      }),
    ).rejects.toThrow('deliberate failure');

    const expectBackendsClosed = async () => {
      const open = await withDatabase(databaseUrl, async (database) => {
        const result = await database.execute<{ pid: number }>(
          sql`select pid from pg_stat_activity`,
        );
        return result.rows.map((row) => row.pid);
      });
      expect(open.filter((pid) => backendIds.includes(pid))).toEqual([]);
    };
    await vi.waitFor(expectBackendsClosed, { interval: 250, timeout: 15_000 });
  });

  it('answers the read-only ping', async () => {
    await expect(createDatabasePing(databaseUrl)()).resolves.toBeUndefined();
  });
});
