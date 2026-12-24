# ADR-011: Transactional operation receipts with a bounded retry window

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** Project owner
- **Required by:** S02 implementation
- **Affected authority:** [Technical specification §8](../../specs.md#8-api-shape), [technical specification §12](../../specs.md#12-security-privacy-and-reliability), and [S02](../../milestone.md#s02--data-foundation)

## Context

Mobile requests can arrive twice or lose the success reply. A reusable database guard must also preserve the storage budget after retries become common.

## Decision

Use a client UUIDv7 per intent and a receipt keyed by authenticated user and operation ID. Canonicalize the validated input in a stable, documented order and hash it with standard SHA-256. Include the versioned operation name in the equality check. Store a small, versioned canonical success result, including stable references if needed. Use a 48-hour window measured from the ID timestamp, allowing at most five minutes of future skew. Replays outside the window are rejected even after cleanup. During the retry window keep input and result formats readable across deployments.

## Options considered

| Option | Advantages | Costs/risks | Evidence |
| --- | --- | --- | --- |
| Transactional receipt with expiry tied to the ID | Parallel requests serialize and expired keys cannot execute after pruning | Clients need a UUIDv7 generator and a defined expiry response | Validation below |
| Store every receipt indefinitely | Replay available without time limits | Unbounded storage growth | Trade-off from the S02 constraints |
| Deduplicate in Vercel memory | Simple on one instance | Concurrent instances and cold starts can apply the same change twice | Trade-off from the S02 constraints |

## Consequences

Use a Read Committed transaction and conflict-safe insert. A losing insert reads the winner in a fresh statement. Check expiry against actual database wall time again after the potentially blocking key claim/read, before applying any change or returning a replay. If cleanup removed a conflicting receipt, recheck expiry before attempting a claim again. Keep the claim, domain writes, result, and commit atomic. Roll back on invalid result or failure. Unknown commit outcomes use the same client ID. Do not perform external side effects inside this helper. Prune expired receipts in bounded transactions using the expiry index, initially via the authorized operator. Before real mutation traffic, the enabling sprint must assign cleanup ownership and prove the cadence and volume fit the budget. Clients reconcile with current state on expiry before starting a new action.

## Validation and acceptance evidence

- **Tests and sources.** AT-05 through AT-07 and AT-12. Verify unique-key and snapshot behavior against [PostgreSQL 17 transaction isolation](https://www.postgresql.org/docs/17/transaction-iso.html).
- **Acceptance reviewer and date.** Project owner, 2026-12-23. [S02 closeout](../reviews/s02-closeout.md).
- **Remaining uncertainty.** Real mutation mix, receipt sizes, and cleanup cadence need evidence before production writes.

## Reversal or migration path

Add a versioned storage or response adapter in a forward migration. Keep honoring all unexpired keys and continue rejecting old IDs during a transition.

## Follow-ups

- [x] Record the accepted decision in the [decision register](README.md#s02-records).
- [ ] Update affected authority documents before implementing a material deviation.
- [x] Link the [S02 test report](../evidence/s02/test-report.md).
