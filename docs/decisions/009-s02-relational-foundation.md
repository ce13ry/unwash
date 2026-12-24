# ADR-009: Track-scoped learning data and schema conventions

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 implementation
- **Affected authority:** [Technical specification §6](../../specs.md#6-data-model), [product onboarding](../../features.md#2-core-features--flows), and [S02](../../milestone.md#s02--data-foundation)

## Context

Unwash needs two Mandarin tracks with independent level ranges and release histories. PostgreSQL 17 supports the UUID type but its built-in UUID generator produces version 4.

## Decision

Use application-generated UUIDv7 for independent product IDs through a maintained library. Use a composite track/ordinal level key so profile foreign keys bind both ends of a range to the same track and a row check can enforce range order. Keep pronunciation as a separate preference. Use UTC instants, checked text states, and named constraints. Create a profile when track and pronunciation are known, and represent a published release as an insert-only record with a database guard against row updates and deletes. Use the column and deletion rules in the [contract](../contracts/s02-contract.md#schema-contract).

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Track-owned ordered levels and releases | Database enforces track consistency and range order | Ordinals are stable once referenced | Validation below |
| Global levels and script preference | Fewer reference rows | Cannot independently represent each track's curriculum | Trade-off from the S02 constraints |
| Track-owned levels with unrelated surrogate IDs | Simple single-column lookups | Range ordering requires a lookup or redundant fields | Trade-off from the S02 constraints |

## Consequences

Fixtures can exercise both tracks without production content. A release records identity and publication time. S04 decides content structure and how to select the release used for new assignments. S09 implements transition and lock enforcement across writes.

## Validation and acceptance evidence

- **Tests and sources.** AT-01 through AT-03. Verify UUID support against [PostgreSQL 17 UUID functions](https://www.postgresql.org/docs/17/functions-uuid.html).
- **Acceptance reviewer and date.** Project owner, 2026-12-23. [S02 closeout](../reviews/s02-closeout.md).
- **Follow-up.** S02 uses `uuid` for UUIDv7. HSK band content, placement rules, and the Traditional production method stay with their scheduled sprints.

## Reversal or migration path

Keep UUIDs stable. A later level-taxonomy revision requires an additive mapping and migration for existing profile ranges and curriculum references.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
