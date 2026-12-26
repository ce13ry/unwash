import {
  appendFileSync,
  closeSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { z } from 'zod';

const PER_REQUEST = 5_000;
const PER_BATCH = 25_000;
const PER_MONTH = 50_000;
const batchIdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const units = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const entitlementSchema = z.strictObject({
  scope: z.string().min(1),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  verifiedUntil: z.iso.datetime(),
  freeUnits: units,
  // Include current billed usage and all outstanding attempts in the billing scope.
  usedOrReservedUnits: units,
  // Already-reserved input in this ledger included in usedOrReservedUnits.
  reconciledLocalUnits: units,
  requestByteLimit: units.min(1),
  reserveMargin: units.min(1),
});
type Entitlement = z.infer<typeof entitlementSchema>;

const attemptSchema = z.strictObject({
  batchId: batchIdSchema,
  bytes: units.min(1).max(PER_REQUEST),
  ceiling: units.max(PER_MONTH),
});

function validateEntitlement(input: Entitlement, now: Date) {
  const checked = entitlementSchema.parse(input);
  if (
    checked.period !== now.toISOString().slice(0, 7) ||
    Date.parse(checked.verifiedUntil) <= now.getTime() ||
    checked.freeUnits - checked.usedOrReservedUnits <= checked.reserveMargin ||
    checked.reconciledLocalUnits > checked.usedOrReservedUnits
  ) {
    throw new Error(
      'The billing scope, period and remaining free allowance must be verified.',
    );
  }
  return checked;
}

export function countSynthesisUnits(ssml: string) {
  if (!ssml || /[\uD800-\uDFFF\0]/u.test(ssml))
    throw new Error('Expected well-formed synthesis input.');
  return Buffer.byteLength(ssml, 'utf8');
}

// One file per verified billing scope and period, under the operator's local control.
export function initializeBudgetLedger(
  path: string,
  entitlement: Entitlement,
  now = new Date(),
) {
  const checked = validateEntitlement(entitlement, now);
  if (checked.reconciledLocalUnits !== 0)
    throw new Error('A new ledger has no reconciled local attempts.');
  writeFileSync(path, JSON.stringify(checked) + '\n', {
    encoding: 'utf8',
    flag: 'wx',
    flush: true,
    mode: 0o600,
  });
}

export function reserveSynthesisAttempt(
  path: string,
  batchId: string,
  ssml: string,
  entitlement: Entitlement,
  now = new Date(),
) {
  const checked = validateEntitlement(entitlement, now);
  const bytes = countSynthesisUnits(ssml);
  if (bytes > checked.requestByteLimit)
    throw new Error('Synthesis input exceeds the verified provider limit.');

  const lock = path + '.lock';
  // An abandoned lock blocks sends until the operator reconciles the ledger.
  const lockHandle = openSync(lock, 'wx', 0o600);
  try {
    const serialized = readFileSync(path, 'utf8');
    if (!serialized.endsWith('\n'))
      throw new Error(
        'Budget ledger is incomplete. Reconcile before retrying.',
      );
    const [header, ...lines] = serialized.slice(0, -1).split('\n');
    if (!header) throw new Error('Budget ledger has no initial entitlement.');
    const original = entitlementSchema.parse(JSON.parse(header));
    if (
      checked.scope !== original.scope ||
      checked.period !== original.period ||
      checked.usedOrReservedUnits < original.usedOrReservedUnits
    ) {
      throw new Error(
        'Verified billing scope or usage conflicts with the budget ledger.',
      );
    }

    let previousTotal = 0;
    let batch = bytes;
    let ceiling = Math.min(
      PER_MONTH,
      original.freeUnits -
        original.usedOrReservedUnits -
        original.reserveMargin,
      checked.freeUnits -
        checked.usedOrReservedUnits -
        checked.reserveMargin +
        checked.reconciledLocalUnits,
    );
    for (const line of lines) {
      const previous = attemptSchema.parse(JSON.parse(line));
      previousTotal += previous.bytes;
      ceiling = Math.min(ceiling, previous.ceiling);
      if (previous.batchId === batchId) batch += previous.bytes;
    }
    const total = previousTotal + bytes;
    if (
      checked.reconciledLocalUnits > previousTotal ||
      batch > PER_BATCH ||
      total > ceiling
    ) {
      throw new Error('Synthesis budget exhausted.');
    }
    // A reservation is durable before returning and is never refunded for a failed or ambiguous send.
    const attempt = attemptSchema.parse({ batchId, bytes, ceiling });
    appendFileSync(path, JSON.stringify(attempt) + '\n', {
      encoding: 'utf8',
      flush: true,
    });
    return { bytes, batch, total };
  } finally {
    closeSync(lockHandle);
    unlinkSync(lock);
  }
}
