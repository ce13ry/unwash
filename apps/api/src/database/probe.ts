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

// Drizzle wraps the driver error, so the Postgres code is on its cause.
function isUniqueViolation(error: unknown) {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  return (cause as { code?: unknown } | undefined)?.code === '23505';
}

export async function runTransactionProbe(
  database: S01Database,
  fixture: TransactionProbeFixture,
): Promise<TransactionProbeResult> {
  const writeReadCount = await (async () => {
    try {
      const selected = await database.transaction(async (transaction) => {
        await transaction.insert(s01TransactionProbe).values({
          probeId: fixture.writeRead.probeId,
          marker: fixture.writeRead.marker,
        });
        return transaction
          .select({ probeId: s01TransactionProbe.probeId })
          .from(s01TransactionProbe)
          .where(eq(s01TransactionProbe.marker, fixture.writeRead.marker));
      });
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
        await database.transaction(async (transaction) => {
          await transaction.insert(s01TransactionProbe).values({
            probeId: fixture.rollback.firstProbeId,
            marker: fixture.rollback.marker,
          });
          await transaction.insert(s01TransactionProbe).values({
            probeId: fixture.rollback.conflictingProbeId,
            marker: fixture.rollback.marker,
          });
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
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
