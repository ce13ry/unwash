# ADR-014: Encrypted logical backups before friend access

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 contract approval and the first-friend gate
- **Affected authority:** [Technical specification §§12 and 15](../../specs.md#12-security-privacy-and-reliability), [S02](../../milestone.md#s02--data-foundation), and [S01A/S01B closeout](../reviews/s01a-s01b-closeout.md)

## Context

The single Supabase project will hold real progress. Supabase Free provides neither automatic backups nor point-in-time recovery. Docker has been unreliable on the development computer.

## Decision

Use native PostgreSQL 17 client tools and `pg_dump` custom-format logical archives over verified direct or session-pooler connections. Dump just the Unwash application schema (including ledger), and include the probe in the initial pre-S02 snapshot if it still exists. Keep matching repo migrations and password-free role/bootstrap instructions. Keep dated, encrypted archives in one private folder on the project owner's Windows PC, outside the repo. The project owner monitors backup success.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Native logical dump and restore | Works with one free project and no working Docker install | An owner must run and check it, and recovery starts from the last dump | Validation below |
| Supabase CLI dump | Provider-documented logical backup | Its dump command requires a working Docker installation | Trade-off from the S02 constraints |
| Managed daily backups | Provider handles the schedule | Requires a paid plan | Trade-off from the S02 constraints |

## Consequences

Take a snapshot before shared migrations and before friend access, then aim for one backup each day while friends can write. If the PC is off at the scheduled time, run the missed backup when it is next on and online. Keep seven daily and four weekly recovery points, with access limited to the project owner. Verify archive readability after each run. Rehearse a restore with synthetic data before invites. Restore to isolated Postgres using the matching schema, roles, grants and ledger, then compare counts and constraints and try the read-only diagnostic. Use synthetic data in CI. Review archive size and transfer budget before invitations and as data grows. A successful daily run keeps potential progress loss to about a day. Missed runs extend that window to the last successful backup. Loss of the PC or its drive can remove every local recovery point.

## Validation and acceptance evidence

- **Tests and sources.** AT-11. [Supabase Free backup policy](https://supabase.com/kb/faqs/platform/free-plan-backups), [PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [Supabase CLI reference](https://supabase.com/docs/reference/cli/supabase-db-dump).
- **Acceptance reviewer and date.** Project owner, 2026-12-23.
- **Rollout evidence.** The pre-migration archive and synthetic restore were verified during S02. The [database runbook](../runbooks/s02-database.md#encrypted-windows-pc-backups) records the backup method. A fresh application-schema archive and a recurring schedule are due before friend access. [S02 test report](../evidence/s02/test-report.md).

## Reversal or migration path

Keep earlier recovery points through any tooling change. Rehearse recovery from the replacement before retiring the prior workflow.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
