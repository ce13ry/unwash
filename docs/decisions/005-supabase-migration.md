# ADR-005: Replace Neon with Supabase Postgres

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** User, by explicit instruction during S01 closeout
- **Required by:** S01A, before S02
- **Affected authority:** `specs.md` Sections 2, 15, 18, and references; `milestone.md` Gate A, S01A, and S02
- **Supersedes:** [ADR-003](003-database-candidate.md)

## Context

S01 proved the database path with Neon. The Gate A comparison then showed that Neon's free allowance of 100 compute hours a month limits how long the database can stay awake. That is about 400 hours a month at the smallest compute size, or roughly 30 to 40 daily users at 70% of the allowance if each has one 15-minute session. This is an estimate; no lesson traffic exists to measure.

Changing provider is cheapest now. Only the disposable probe table exists, and there is no user data.

## Decision

Use Supabase as the managed PostgreSQL provider, with Drizzle and committed SQL migrations. Sprint S01A performs and verifies the migration. S02 cannot start until S01A is Done.

This record covers the database only. Clerk remains the authentication direction and Cloudflare R2 the audio-storage direction. Supabase Auth, Storage, Realtime, Edge Functions, and client-side database access are not adopted.

The choice of provider is accepted, but Supabase has not been tested with Unwash. S01A must supply that evidence. If it cannot meet S01A's acceptance criteria, return to the user with the results before changing provider again.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Supabase | No published compute-hour limit on Free; no five-minute sleep | 500 MB free storage; low-activity free projects pause after about a week and are resumed by hand; no automatic free backups; 2 active free projects; paid plan starts at $25/month; untested with Unwash | Provider documentation only |
| Neon | Passed S01's transaction and preview checks; wakes automatically; 1 GB free storage; usage-based paid plan with no minimum | 100 free compute hours a month; compute stops when they run out; cold starts | [Provider comparison](../evidence/s01/provider-comparison.md) |

## Consequences

- The Neon HTTP driver and its `batch` transactions must be replaced.
- S01's Neon timings do not describe Supabase. Latency and Worker CPU must be measured again.
- Free projects need a pause and restore procedure, and a backup approach before real user data exists.
- The user decided on 2026-12-23 to use one Supabase project, which will become production. Local work and CI use a disposable container. The [S01A contract](../contracts/s01a-contract.md) lists the consequences, including the open decision on preview after launch.
- Supabase can expose tables through its own data API. Access must be closed, because all product access goes through the Worker.

## Validation and acceptance evidence

- Sources checked 2026-12-23: <https://supabase.com/pricing>; <https://supabase.com/docs/guides/platform/free-project-pausing>; <https://supabase.com/docs/guides/platform/compute-and-disk>; <https://neon.com/docs/introduction/plans>; <https://neon.com/pricing>
- Acceptance reviewer and date: User, 2026-12-23 (choice of provider only).
- Uncertainty that remains: driver and connection mode, Worker CPU, latency, and environment separation. S01A owns these.

## Reversal or migration path

Both providers are PostgreSQL. The connection is isolated in `apps/api/src/database/client.ts`, and schema and SQL migrations are portable. Keep the Neon project until S01A is Done; deleting it needs separate user approval.

## Follow-ups

- [x] Update the decision register and `specs.md`.
- [x] Complete S01A and link its evidence: [closeout review](../reviews/s01a-s01b-closeout.md).
