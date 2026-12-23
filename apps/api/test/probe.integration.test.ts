import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../src/database/client';
import {
  runTransactionProbe,
  type TransactionProbeFixture,
} from '../src/database/probe';

const databaseUrl = process.env.DATABASE_URL;
const integration = describe.runIf(Boolean(databaseUrl));

integration('Neon transaction probe', () => {
  it('proves write/read and rollback through the candidate driver', async () => {
    const fixturePath = fileURLToPath(
      new URL(
        '../../../docs/fixtures/s01/database-probe.json',
        import.meta.url,
      ),
    );
    const fixture = JSON.parse(
      await readFile(fixturePath, 'utf8'),
    ) as TransactionProbeFixture;
    const result = await runTransactionProbe(
      createDatabase(databaseUrl as string),
      fixture,
    );

    expect(result).toEqual({
      rollbackCountAfterFailure: 0,
      rollbackFailedAsExpected: true,
      writeReadCount: 1,
    });
  });
});
