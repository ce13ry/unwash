# ADR-012: Private application schema and limited API login

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 implementation
- **Affected authority:** [Technical specification §12](../../specs.md#12-security-privacy-and-reliability), [S02](../../milestone.md#s02--data-foundation), and [ADR-008](008-vercel-supabase-connection.md)

## Context

The current Vercel login is postgres. Migration 0002 removes selected public-schema table defaults for its creator. Functions and sequences need their own checks.

## Decision

Use the login `unwash_api` with no ownership, elevated role memberships, role/database creation, replication, or RLS bypass. Provision it through an authorized operator, with no password in SQL history. The operator connects separately as `postgres` and assumes `unwash_owner`, a no-login role, for app SQL. Put product tables and the ledger in the unexposed `unwash` schema. Explicitly deny public roles and grant runtime usage and per-table privileges/policies only as needed. In S02 the runtime reads tracks, levels, and releases and can run the read-only diagnostic.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Private schema, separate runtime and owner | Smaller default exposure and limited runtime authority | Requires a new role, grants, and an approved Vercel credential cutover | Validation below |
| Keep using postgres in Vercel | No credential changes | Runtime can change schema and bypass protections | Trade-off from the S02 constraints |
| Restricted login with app tables in public | Smaller ownership change | More dependence on exposed-schema grants | Trade-off from the S02 constraints |

## Consequences

Revoke default table, sequence, and routine privileges from Supabase public roles for the actual app creator, including globally scoped grants that would override a schema-only revoke. Revoke implicit global PUBLIC execute on future routines created by `unwash_owner`. Also revoke `postgres`'s named public-role sequence/routine defaults in the legacy `public` schema, audit any applicable global grants, and check existing project-owned app objects. Keep managed objects out of the change and require individual grants review if a future app object ever needs to live in `public`. Treat migration role changes as a new permissions audit. Check owner, effective and inherited grants, and RLS with canary objects, plus the actual pooler login during rollout. Keep verified TLS and transaction pooling for runtime.

## Validation and acceptance evidence

- **Tests and sources.** AT-09 and AT-10. [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api), [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [PostgreSQL default privileges](https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html).
- **Acceptance reviewer and date.** Project owner, 2026-12-23. [S02 closeout](../reviews/s02-closeout.md).
- **Rollout evidence.** The live grant audit passed and Vercel's read-only diagnostic reached Supabase through the verified restricted role. [S02 test report](../evidence/s02/test-report.md#live-rollout-and-recovery).

## Reversal or migration path

Redeploy a compatible build with the restricted login during rollback. Change grants or rotate the runtime credential through the operator runbook.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
