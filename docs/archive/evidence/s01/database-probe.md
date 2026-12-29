# S01 Neon Database Probe

- Date: 2026-12-23
- Provider: Neon project used only for development, default branch (named `production`)
- Region: AWS US West 2 (Oregon)
- Driver: `@neondatabase/serverless` 1.2.2 over HTTP
- ORM: Drizzle ORM 0.45.4
- Schema revision: `apps/api/drizzle/0000_s01_transaction_probe.sql`
- Relation: disposable `s01_transaction_probe` only

## Transaction result

The live API suite ran all 13 tests and passed. The integration test proved:

- an insert and following select in one non-interactive batch returned exactly
  one row;
- a deliberate duplicate-marker insert produced the expected constraint
  failure;
- the failed batch rolled back, leaving zero rows for the rollback marker;
- `finally` cleanup ran for both markers; and
- a separate cleanup query found zero remaining fixture rows.

The project has no live application or real user data. No connection string, hostname, password,
user metadata, or provider payload is stored in this evidence.

## Deployed access and idle/warm result

Preview version `3abddd82-3d7d-41db-9b9a-b43b6b514f7b` ran the authenticated
`diagnostic.database` read-only access check after more than five minutes of
database inactivity, then immediately reran it warm. This was repeated five
times from the same browser session and deployment. All ten database requests
returned `200`/`ok` from Cloudflare's YVR edge.

- Cold browser-route median: `751.6 ms` (range `343.0-966.1 ms`)
- Warm browser-route median: `94.9 ms` (range `65.4-97.6 ms`)
- Cold Worker-wall median: `708 ms`
- Warm Worker-wall median: `50 ms`
- Worker CPU median: `3 ms` for both cold and warm groups

The deployed diagnostic executes `select 1`; it does not repeat the write/read
and rollback transaction through a public route. The full transaction proof is
the controlled integration test above. On 2026-12-23 the
user accepted this as sufficient for AT-09 and chose to keep the deployed route
read-only. The transaction has therefore not run inside the deployed Worker;
The user later extended this decision to Gate A; see `gate-a-review.md`.
