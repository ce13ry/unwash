import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { validate, version } from 'uuid';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };
type Transaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

const retryWindowMs = 48 * 60 * 60 * 1000;
const futureSkewMs = 5 * 60 * 1000;

export class OperationError extends Error {
  constructor(
    readonly code:
      'INVALID_REQUEST' | 'OPERATION_ID_EXPIRED' | 'OPERATION_ID_CONFLICT',
  ) {
    super(code);
  }
}

function canonicalJson(value: Json): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value))
    return '[' + value.map(canonicalJson).join(',') + ']';
  return (
    '{' +
    Object.keys(value)
      .sort()
      .map((key) => JSON.stringify(key) + ':' + canonicalJson(value[key]!))
      .join(',') +
    '}'
  );
}

type Operation<Result extends JsonObject> = {
  userId: string;
  operationId: string;
  name: string;
  input: Json;
  parseResult: (value: unknown) => Result;
  apply: (transaction: Transaction) => Promise<Result>;
};

/** Input and result must already be bounded by the versioned command's schema. */
export async function applyOperation<Result extends JsonObject>(
  database: NodePgDatabase,
  operation: Operation<Result>,
  afterCommit?: (result: Result) => void,
): Promise<Result> {
  const { userId, operationId, name, input, parseResult, apply } = operation;
  if (!validate(operationId) || version(operationId) !== 7) {
    throw new OperationError('INVALID_REQUEST');
  }
  const issuedAt = Number.parseInt(
    operationId.slice(0, 8) + operationId.slice(9, 13),
    16,
  );
  const expiresAt = (issuedAt + retryWindowMs) / 1000;
  const inputHash = createHash('sha256').update(canonicalJson(input)).digest();

  const { result, applied } = await database.transaction(
    async (tx) => {
      async function checkWindow() {
        const { rows } = await tx.execute<{
          expired: boolean;
          future: boolean;
        }>(sql`
        select wall_time >= to_timestamp(${expiresAt}) as expired,
          wall_time < to_timestamp(${(issuedAt - futureSkewMs) / 1000}) as future
        from (select clock_timestamp() as wall_time) as clock
      `);
        const window = rows[0]!;
        if (window.expired) throw new OperationError('OPERATION_ID_EXPIRED');
        if (window.future) throw new OperationError('INVALID_REQUEST');
      }

      await checkWindow();
      const claim = await tx.execute(sql`
      insert into unwash.operation_idempotency
        (user_id, operation_id, operation_name, input_hash, created_at, expires_at)
      select ${userId}, ${operationId}, ${name}, ${inputHash},
        wall_time, to_timestamp(${expiresAt})
      from (select clock_timestamp() as wall_time) as clock
      where wall_time < to_timestamp(${expiresAt})
      on conflict (user_id, operation_id) do nothing
      returning operation_id
    `);

      if (claim.rows.length === 1) {
        await checkWindow();
        const result = parseResult(await apply(tx));
        const saved = await tx.execute<{ result: unknown }>(sql`
        update unwash.operation_idempotency
        set result = ${JSON.stringify(result)}::jsonb
        where user_id = ${userId} and operation_id = ${operationId}
        returning result
      `);
        return { result: parseResult(saved.rows[0]?.result), applied: true };
      }

      // Read Committed gives this statement a new snapshot after waiting for the winner.
      const {
        rows: [receipt],
      } = await tx.execute<{
        operation_name: string;
        input_hash: Buffer;
        result: unknown;
      }>(sql`
      select operation_name, input_hash, result from unwash.operation_idempotency
      where user_id = ${userId} and operation_id = ${operationId}
    `);
      await checkWindow();
      // Cleanup only removes expired keys. A missing live receipt is an invariant failure.
      if (!receipt) throw new Error('Committed operation receipt is missing.');
      if (
        receipt.operation_name !== name ||
        !receipt.input_hash.equals(inputHash)
      ) {
        throw new OperationError('OPERATION_ID_CONFLICT');
      }
      return { result: parseResult(receipt.result), applied: false };
    },
    { isolationLevel: 'read committed' },
  );
  if (applied && afterCommit) {
    try {
      afterCommit(result);
    } catch {
      console.error(
        JSON.stringify({ code: 'POST_COMMIT_NOTIFICATION_FAILED' }),
      );
    }
  }
  return result;
}
