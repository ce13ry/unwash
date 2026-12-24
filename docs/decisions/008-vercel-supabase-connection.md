# ADR-008: Connect Vercel to Supabase through the transaction pooler

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** User, on the S01B contract pass recommendation
- **Required by:** S01B implementation
- **Affected authority:** `specs.md` Sections 2 and 15
- **Supersedes:** [ADR-006](006-supabase-connection.md)

## Context

[ADR-007](007-vercel-hosting.md) moves the API off Cloudflare, so Hyperdrive is no longer available as a binding. Supabase recommends its transaction pooler (port 6543) for serverless functions. One Vercel function instance can serve several requests, so connections can be reused between them.

## Decision

Use a `pg` pool through Drizzle's `node-postgres` driver, connected to Supabase's transaction pooler.

- Create one small pool per function instance, on first database use, and register it with Vercel's `attachDatabasePool` so idle connections close before the instance is suspended.
- Start with at most 5 connections per instance. Confirm the project's pooler limits during implementation.
- Verify the server certificate against Supabase's root certificate. Encryption without verification is not acceptable. The code ignores SSL options in the connection string, because `pg` would let them turn the check off.
- Do not use named prepared statements. The transaction pooler does not support them.
- Transactions use Drizzle's `transaction` callback. Do not rely on session state between transactions.

## Options considered

| Option | Advantages | Costs/risks |
| --- | --- | --- |
| Transaction pooler with a reused `pg` pool | Supabase's serverless recommendation; keeps the current driver and transactions; no extra service | No named prepared statements; pool size needs care |
| Session pooler | Full session features | Each client holds a database connection, which many instances could exhaust |
| Direct connection | Fewest parts | Needs IPv6 or a paid add-on; no pooling across instances |

## Consequences

- Hyperdrive's 100,000 queries-a-day limit no longer applies.
- `DATABASE_URL` becomes a server secret in Vercel.
- The connection still uses the `postgres` role. S02 must choose a role with fewer privileges.

## Validation and acceptance evidence

- Sources checked 2026-12-23: <https://supabase.com/docs/guides/database/connecting-to-postgres>; <https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package>
- Acceptance reviewer and date: User, 2026-12-23. Verified in S01B.
- Uncertainty that remains: simultaneous checks were tested against a test database only, not through Supabase's pooler or across several Vercel instances.

## Reversal or migration path

The change stays inside `apps/api/src/database/client.ts`. If the pool misbehaves, use one connection per request, which is the current behavior.

## Follow-ups

- [x] Link S01B evidence: [test report](../evidence/s01b/test-report.md).
