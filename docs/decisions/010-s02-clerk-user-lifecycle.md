# ADR-010: Lazy Clerk identity provisioning with a deletion tombstone

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 implementation
- **Affected authority:** [Technical specification §5](../../specs.md#5-authentication-and-accounts), [S05](../../milestone.md#s05--account-entry), and [ADR-002](002-clerk-verification-boundary.md)

## Context

The API currently verifies a Clerk subject. Webhooks can be delayed, repeated, or delivered out of order.

## Decision

Define `ensureUser` as an idempotent operation keyed by verified subject, with active-row lookup, conflict-safe insert, and a terminal deletion tombstone. S05 uses it once per authenticated product API request. The signed webhook uses the same creation rule for create/update and atomically inserts or marks a tombstone for delete. Preserve product-owned fields and use only the provider ID. No Clerk user details or request payloads go in storage or logs. A tombstone retains the provider ID under the unique constraint until a later authorized erasure policy defines safe removal. With soft deletion, dependent data remains inaccessible. Any hard purge is controlled and cascades in Postgres. See the [contract](../contracts/s02-contract.md#identity-and-retries).

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Lazy provisioning plus verified webhooks | Sign-in works during delayed delivery and deletion can disable local access | Requires handling concurrent requests and reordered events | Validation below |
| Webhook-only provisioning | Fewer database lookups during requests | A delayed webhook can block a signed-in learner | Trade-off from the S02 constraints |
| Lazy provisioning alone | Simplest entry flow | Misses the account-deletion signal | Trade-off from the S02 constraints |

## Consequences

An existing app user is resolved without an extra HTTP request or a provider lookup. Serialize identity changes by the unique key. S05 must check active identity within protected writes where deletion can race. S05 wires the route, verification, retries, and browser flow. Handle permanent account erasure and the Clerk instance change through their later reviews.

## Validation and acceptance evidence

- **Tests and sources.** AT-02 checks the uniqueness constraint. S05 verifies signed deliveries, duplicate and concurrent creation, deletion before creation, and failure retry. [Clerk webhook delivery](https://clerk.com/docs/guides/development/webhooks/overview).
- **Acceptance reviewer and date.** Project owner, 2026-12-23. [S02 closeout](../reviews/s02-closeout.md).
- **Remaining uncertainty.** Final erasure policy and the production Clerk cutover require separate decisions before their gates.

## Reversal or migration path

Keep the internal UUID and product foreign keys stable if the provider changes. Define and review an explicit identity mapping before changing issuers.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
