# ADR-013: Manual migration releases with verified history

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 implementation
- **Affected authority:** [Technical specification §16](../../specs.md#16-environments-and-delivery), [S02](../../milestone.md#s02--data-foundation), and [ADR-007](007-vercel-hosting.md)

## Context

The current db:apply replays raw SQL over a blank database. Supabase already has 0000–0002, and Vercel deploys code automatically when main changes.

## Decision

Extend the existing numbered SQL workflow with an application-owned ledger storing unique migration ID/filename, SHA-256 checksum, and applied time. Normalize line endings before checksumming so Windows and CI agree. Preserve 0000–0002 byte-for-byte in Git. Bootstrap roles and the ledger under one session advisory lock, using a separate explicit migration URL and verified TLS on remote connections. Run each pending file and ledger insert in one transaction. Enforce ordered prefix history, reject mismatched or missing files, and allow one runner at a time. Keep explicit reviewed SQL for grants, constraints, and destructive changes alongside the Drizzle model. Retire the current in-place generation command until a future workflow can generate against a verified baseline.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Keep numbered SQL and add a verified ledger | Preserves applied history and handles grants and legacy bootstrap | Runner and schema parity need tests | Validation below |
| Adopt generated migrations and rewrite the starting history | Uses generated metadata from the start | Loses continuity with the applied SQL without a separate reconciliation | Trade-off from the S02 constraints |
| Run migrations during every deployment | Fewer manual steps | Ties privileged schema changes to an automatic deploy | Trade-off from the S02 constraints |

## Consequences

The baseline mode is one-time and explicitly operator-selected for a database with no prior S02 ledger entries. Under the lock, compare the legacy probe columns/defaults/constraints, RLS/policies, ownership, effective grants, and applicable creator defaults to the reviewed baseline for that environment. Confirm no partial S02 objects and record checksums for exactly 0000–0002 together after verification. Capture observed baselining time and the operator's evidence of historical application. On a blank target, apply those files normally as postgres. Run new app DDL as the application owner and legacy retirement as postgres. Pre-apply compatible schema changes before merge. The migration credential never goes to Vercel or pull-request CI.

## Validation and acceptance evidence

- **Tests and sources.** AT-01, AT-08 through AT-10, and AT-12. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [Vercel rollbacks](https://vercel.com/docs/instant-rollback).
- **Acceptance reviewer and date.** Project owner, 2026-12-23. [S02 closeout](../reviews/s02-closeout.md).
- **Rollout evidence.** The legacy catalog matched the known baseline and the serving and rollback builds used the table-independent diagnostic before the probe was dropped. [S02 test report](../evidence/s02/test-report.md#live-rollout-and-recovery).

## Reversal or migration path

Roll back a failed transaction in place. Correct committed shared schema with a forward migration. Reset disposable databases by replaying history, and restore reviewed backups for disaster recovery.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
