# ADR-006: Connect Workers to Supabase through Hyperdrive

- **Status:** Superseded by [ADR-008](008-vercel-supabase-connection.md)
- **Date:** 2026-12-23
- **Decision owner:** User, on the S01A contract pass recommendation
- **Required by:** S01A implementation
- **Affected authority:** `specs.md` Sections 2, 15, and 16; `milestone.md` S01A

## Context

[ADR-005](005-supabase-migration.md) chose Supabase but left the driver and connection mode open. Workers Free allows 10 ms of CPU per request; time spent waiting for the database does not count. Opening a new database connection from each request also takes several network round trips, and the preview database is in Ohio (`us-east-2`).

The provider documents differ. Supabase recommends its transaction pooler for serverless code. Cloudflare recommends Hyperdrive with Supabase's direct connection string, because Hyperdrive does its own pooling.

## Decision

Use Cloudflare Hyperdrive, with query caching disabled, and `node-postgres` (`pg`) through Drizzle's `node-postgres` driver.

- Create one client per request, only when a procedure needs the database, and close it when the work ends.
- Hyperdrive holds the Supabase direct connection string. The Worker no longer has a `DATABASE_URL` secret.
- Transactions use Drizzle's `transaction` callback. Do not rely on session state between transactions.
- Caching is disabled because a cached read can be up to 60 seconds old, with no invalidation after a write. That would break lesson state.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Hyperdrive + `pg` | Cloudflare's recommended driver and Supabase path; pooling near the database; included on Workers Free | 100,000 queries a day on Free; about 20 database connections; one more service to configure | Cloudflare documentation |
| Hyperdrive + Postgres.js | Supported by Hyperdrive | Cloudflare lists Drizzle with Postgres.js as a known issue | Cloudflare documentation |
| Supabase transaction pooler, no Hyperdrive | Fewer parts; Supabase's general serverless advice | Full connection setup from the Worker; no prepared statements or pipelining in this mode | Supabase documentation |
| Supabase Data API | Works over HTTPS | Requires the public API that this project keeps off; no general multi-statement transactions from the Worker | ADR-005 |

## Consequences

- S02 can use interactive transactions, which the Neon HTTP driver did not support.
- The Hyperdrive query limit becomes a capacity limit. At the planned 50,000 requests a day, the average must stay below 2 queries per request, or 1.4 to stay under 70% of the limit. S01A does not test this.
- The Hyperdrive configuration ID is committed in `wrangler.jsonc`. It is an identifier, not a credential.

## Validation and acceptance evidence

- Sources checked 2026-12-23: <https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/supabase/>; <https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/drizzle-orm/>; <https://developers.cloudflare.com/hyperdrive/platform/limits/>; <https://developers.cloudflare.com/hyperdrive/platform/pricing/>; <https://developers.cloudflare.com/hyperdrive/concepts/query-caching/>; <https://supabase.com/docs/guides/database/connecting-to-postgres>
- Acceptance reviewer and date: User, 2026-12-23. Runtime evidence is still required in S01A.
- Uncertainty that remains: Worker CPU, latency to Ohio, and Hyperdrive's connection to this project. The documentation does not state how clients should be closed; S01A tests it.

## Reversal or migration path

If Hyperdrive cannot reach the direct endpoint, try the session-pooler string in Hyperdrive. If Hyperdrive itself fails, test `pg` with the Supabase transaction pooler. Both keep the same driver and stay inside the database adapter. If neither meets the contract, stop and return to the user.

## Follow-ups

- [x] Mark Accepted when the user approves the S01A contract.
- [x] Add Hyperdrive and its query limit to `specs.md` during implementation.
- [x] Link S01A evidence: [Cloudflare CPU results](../evidence/s01a/cloudflare-cpu.md).
