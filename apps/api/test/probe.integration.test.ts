import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDatabasePing,
  getDatabase,
  maxConnections,
} from '../src/database/client';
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
  let database: ReturnType<typeof getDatabase>;

  beforeAll(() => {
    database = getDatabase(databaseUrl);
  });
  afterAll(() => database.$client.end());

  it('proves write/read and rollback through the runtime driver', async () => {
    const result = await runTransactionProbe(database, await loadFixture());

    expect(result).toEqual({
      rollbackCountAfterFailure: 0,
      rollbackFailedAsExpected: true,
      writeReadCount: 1,
    });
  });

  it('leaves no fixture rows behind', async () => {
    const fixture = await loadFixture();
    const result = await database.execute<{ count: number }>(
      sql`select count(*)::int as count from s01_transaction_probe
          where marker in (${fixture.writeRead.marker}, ${fixture.rollback.marker})`,
    );

    expect(result.rows[0]?.count).toBe(0);
  });

  it('enables row level security on the probe table without policies', async () => {
    const result = await database.execute<{
      enabled: boolean;
      policies: number;
    }>(
      sql`select c.relrowsecurity as enabled,
            (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
          from pg_class c where c.oid = 'public.s01_transaction_probe'::regclass`,
    );

    expect(result.rows[0]).toEqual({ enabled: true, policies: 0 });
  });

  it('reuses connections and stays within the limit', async () => {
    const pool = database.$client;
    const ping = createDatabasePing(databaseUrl);
    let opened = 0;
    pool.on('connect', () => (opened += 1));

    for (let check = 0; check < 25; check += 1) await ping();
    expect(opened).toBeLessThanOrEqual(1);

    await Promise.all(Array.from({ length: 20 }, () => ping()));
    expect(pool.totalCount).toBeLessThanOrEqual(maxConnections);
    expect(pool.idleCount).toBe(pool.totalCount);
    expect(pool.waitingCount).toBe(0);
  });

  it('returns the connection after a failed transaction', async () => {
    const pool = database.$client;

    await expect(
      database.transaction(async () => {
        throw new Error('deliberate failure');
      }),
    ).rejects.toThrow('deliberate failure');

    expect(pool.idleCount).toBe(pool.totalCount);
  });

  // Plain Postgres has neither role, so this check matters on Supabase.
  it('gives the Supabase data API roles no access to tables', async () => {
    const rollback = new Error('rollback');
    let granted: unknown[] | undefined;
    await database
      .transaction(async (transaction) => {
        await transaction.execute(
          sql`create table public.s01a_default_privileges (id int)`,
        );
        const result = await transaction.execute(
          sql`select r.rolname, c.relname, p.name
              from pg_roles r
              cross join pg_class c
              cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(name)
              where r.rolname in ('anon', 'authenticated')
                and c.relnamespace = 'public'::regnamespace
                and c.relkind = 'r'
                and has_table_privilege(r.oid, c.oid, p.name)`,
        );
        granted = result.rows;
        throw rollback;
      })
      .catch((error: unknown) => {
        if (error !== rollback) throw error;
      });

    expect(granted).toEqual([]);
  });
});
