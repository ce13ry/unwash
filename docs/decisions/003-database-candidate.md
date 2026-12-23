# ADR-003: Use Neon HTTP as the S01 database candidate

- **Status:** Superseded by [ADR-005](005-supabase-migration.md) on 2026-12-23
- **Date:** 2026-12-21
- **Decision owner:** S01 contract pass; Gate A reviewer owns final disposition
- **Required by:** S01 implementation and Gate A
- **Affected authority:** `specs.md` Sections 2, 6, 12, and 15; `milestone.md` S01 and Gate A

## Context

S01 needs a real Postgres transaction from Cloudflare Workers through Drizzle. The roadmap requires an evidence-based Neon-versus-Supabase conclusion after measuring the walking skeleton. Provider limits and runtime behavior are time-sensitive.

## Decision

Implement the S01 candidate with Drizzle and Neon's HTTP serverless transport, limited to single queries and non-interactive transactions. Prove rollback with the disposable `s01_transaction_probe` fixture. Keep provider-specific construction inside the database adapter and use a separate controlled migration connection.

This is not the Gate A provider acceptance. Promote Neon to Accepted only after deployed transaction, cold/warm, free-envelope, and comparison evidence passes. Revise this ADR before broader work if that evidence favors Supabase or another compatible Postgres provider.

## Options considered

| Option                                | Advantages                                                                                                                      | Costs/risks                                                                                                | Evidence                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Neon HTTP serverless driver           | Documented Worker fit; non-interactive transactions; scale-to-zero; 1 GB/project and 5 GB transfer/project on current Free plan | Cold starts/suspension; HTTP transport is not for interactive transactions                                 | Neon/Drizzle docs and current plan docs      |
| Neon WebSocket transport              | Interactive transactions                                                                                                        | More connection/runtime complexity than the S01 probe needs                                                | Neon connection-selection docs               |
| Supabase Postgres                     | Standard Postgres, pooler/HTTP options, larger platform if later needed                                                         | Current Free database allowance is smaller; inactive free projects pause; bundled services are unnecessary | Supabase pricing and Worker integration docs |
| Cloudflare Hyperdrive plus TCP driver | Platform pooling and standard driver                                                                                            | Adds infrastructure before need is measured                                                                | Deferred unless HTTP evidence fails          |

## Consequences

S01 cannot use interactive transaction callbacks as an implicit requirement. The probe table is disposable and cannot become a user model. Provider limits must be rechecked at Gate A rather than copied forward indefinitely.

## Validation and acceptance evidence

- Tests, measurements, prototypes, or source links: <https://neon.com/docs/connect/choose-connection>; <https://neon.com/docs/serverless/serverless-driver>; <https://orm.drizzle.team/docs/connect-neon>; <https://neon.com/docs/introduction/plans>; <https://supabase.com/pricing>
- Acceptance reviewer and date: Pending Gate A.
- Uncertainty that remains: Real Worker latency, cold behavior, transaction compatibility through pinned versions, and operational fit.

## Reversal or migration path

Both candidates are PostgreSQL. Preserve committed SQL migrations and Drizzle schemas, replace the adapter/connection configuration, and rerun the same transaction and capacity evidence.

## Follow-ups

- [x] Collect cold/warm samples. The transaction was proven by the controlled integration test, which the user accepted in place of a deployed transaction.
- [x] Complete the current provider comparison.
- [x] Mark this ADR Accepted, Rejected, or Superseded at Gate A.
- [x] Link the [S01 closeout record](../reviews/s01-closeout.md).
