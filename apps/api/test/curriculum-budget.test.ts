import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  countSynthesisUnits,
  initializeBudgetLedger,
  reserveSynthesisAttempt,
} from '../scripts/curriculum/budget';

const directories: string[] = [];
const now = new Date('2026-12-24T12:00:00Z');
const entitlement = {
  scope: 'test-sku',
  period: '2026-12',
  verifiedUntil: '2026-12-26T00:00:00Z',
  freeUnits: 4_000_000,
  usedOrReservedUnits: 0,
  reconciledLocalUnits: 0,
  requestByteLimit: 5_000,
  reserveMargin: 1_000,
};
function ledgerPath() {
  const directory = mkdtempSync(join(tmpdir(), 'unwash-s04-budget-'));
  directories.push(directory);
  return join(directory, 'ledger.jsonl');
}
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe('curriculum synthesis budget', () => {
  it('counts UTF-8 SSML and rejects requests beyond the provider or local cap', () => {
    expect(countSynthesisUnits('<speak>行lü3</speak>')).toBe(22);
    const path = ledgerPath();
    initializeBudgetLedger(path, entitlement, now);
    expect(
      reserveSynthesisAttempt(
        path,
        'fixture',
        'x'.repeat(5_000),
        entitlement,
        now,
      ).bytes,
    ).toBe(5_000);
    expect(() =>
      reserveSynthesisAttempt(
        path,
        'fixture',
        'x'.repeat(5_001),
        entitlement,
        now,
      ),
    ).toThrow();
    expect(() =>
      reserveSynthesisAttempt(
        path,
        'fixture',
        'xx',
        { ...entitlement, requestByteLimit: 1 },
        now,
      ),
    ).toThrow('provider limit');
  });

  it('charges retries and stops at both local limits', () => {
    const path = ledgerPath();
    initializeBudgetLedger(path, entitlement, now);
    for (const batch of ['first', 'second']) {
      for (let index = 0; index < 5; index++) {
        reserveSynthesisAttempt(
          path,
          batch,
          'x'.repeat(5_000),
          entitlement,
          now,
        );
      }
      expect(() =>
        reserveSynthesisAttempt(path, batch, 'x', entitlement, now),
      ).toThrow('exhausted');
    }
    expect(() =>
      reserveSynthesisAttempt(path, 'third', 'x', entitlement, now),
    ).toThrow('exhausted');
  });

  it('respects revised headroom without forgetting local attempts', () => {
    const path = ledgerPath();
    initializeBudgetLedger(path, entitlement, now);
    reserveSynthesisAttempt(path, 'fixture', 'abcde', entitlement, now);
    const reduced = {
      ...entitlement,
      freeUnits: 1_020,
      usedOrReservedUnits: 10,
      reconciledLocalUnits: 5,
    };
    expect(
      reserveSynthesisAttempt(path, 'fixture', '1234567890', reduced, now)
        .total,
    ).toBe(15);
    expect(() =>
      reserveSynthesisAttempt(path, 'fixture', 'x', reduced, now),
    ).toThrow('exhausted');
    expect(() =>
      reserveSynthesisAttempt(path, 'fixture', 'x', entitlement, now),
    ).toThrow('exhausted');
  });

  it('fails closed for an unknown, expired, locked or damaged ledger', () => {
    const path = ledgerPath();
    expect(() =>
      reserveSynthesisAttempt(path, 'fixture', 'x', entitlement, now),
    ).toThrow();
    initializeBudgetLedger(path, entitlement, now);
    expect(() => initializeBudgetLedger(path, entitlement, now)).toThrow();
    expect(() =>
      reserveSynthesisAttempt(
        path,
        'fixture',
        'x',
        entitlement,
        new Date('2027-01-01Z'),
      ),
    ).toThrow('verified');
    writeFileSync(path + '.lock', '', { flag: 'wx' });
    expect(() =>
      reserveSynthesisAttempt(path, 'fixture', 'x', entitlement, now),
    ).toThrow();
    const damaged = ledgerPath();
    writeFileSync(damaged, '{', { flag: 'wx' });
    expect(() =>
      reserveSynthesisAttempt(damaged, 'fixture', 'x', entitlement, now),
    ).toThrow('incomplete');
  });
});
