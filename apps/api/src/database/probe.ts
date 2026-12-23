import { eq } from 'drizzle-orm';
import type { S01Database } from './client';
import { s01TransactionProbe } from './schema';

export type TransactionProbeFixture = {
  rollback: {
    conflictingProbeId: string;
    firstProbeId: string;
    marker: string;
  };
  writeRead: {
    marker: string;
    probeId: string;
  };
};

export type TransactionProbeResult = {
  rollbackCountAfterFailure: number;
  rollbackFailedAsExpected: boolean;
  writeReadCount: number;
};

export async function runTransactionProbe(
  database: S01Database,
  fixture: TransactionProbeFixture,
): Promise<TransactionProbeResult> {
  const writeReadCount = await (async () => {
    try {
      const [, selected] = await database.batch([
        database.insert(s01TransactionProbe).values({
          probeId: fixture.writeRead.probeId,
          marker: fixture.writeRead.marker,
        }),
        database
          .select({ probeId: s01TransactionProbe.probeId })
          .from(s01TransactionProbe)
          .where(eq(s01TransactionProbe.marker, fixture.writeRead.marker)),
      ]);
      return selected.length;
    } finally {
      await database
        .delete(s01TransactionProbe)
        .where(eq(s01TransactionProbe.marker, fixture.writeRead.marker));
    }
  })();

  const rollback = await (async () => {
    let rollbackFailedAsExpected = false;
    try {
      try {
        await database.batch([
          database.insert(s01TransactionProbe).values({
            probeId: fixture.rollback.firstProbeId,
            marker: fixture.rollback.marker,
          }),
          database.insert(s01TransactionProbe).values({
            probeId: fixture.rollback.conflictingProbeId,
            marker: fixture.rollback.marker,
          }),
        ]);
      } catch {
        rollbackFailedAsExpected = true;
      }

      const rows = await database
        .select({ probeId: s01TransactionProbe.probeId })
        .from(s01TransactionProbe)
        .where(eq(s01TransactionProbe.marker, fixture.rollback.marker));
      return {
        countAfterFailure: rows.length,
        failedAsExpected: rollbackFailedAsExpected,
      };
    } finally {
      await database
        .delete(s01TransactionProbe)
        .where(eq(s01TransactionProbe.marker, fixture.rollback.marker));
    }
  })();

  return {
    rollbackCountAfterFailure: rollback.countAfterFailure,
    rollbackFailedAsExpected: rollback.failedAsExpected,
    writeReadCount,
  };
}
