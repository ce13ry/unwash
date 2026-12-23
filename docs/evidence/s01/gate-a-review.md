# Gate A Review

- Date: 2026-12-23
- Result: Accepted with one user-approved exception and one binding condition
- Acceptance authority: User decisions on 2026-12-23
- Next permitted work: S01A contract pass only, on a new instruction

## Results

| Gate A requirement | Result | Evidence |
| --- | --- | --- |
| Deployed web client can call the Worker API | Pass | `browser/`, `api-samples/preview-samples.md` |
| Token verification proven with a test identity | Pass | AT-03 and AT-04 in `test-report.md` |
| Real transaction reaches candidate Postgres through Drizzle | Pass | `database-probe.md`; run from the integration test, not the deployed Worker |
| Authorization failure demonstrated | Pass | AT-03; deployed `401` samples |
| Retry/idempotency demonstrated | **Exception** | Not demonstrated; deferred to S02 |
| Worker CPU/request and database wake-up latency recorded | Pass | `runtime-observations.csv` (Neon only) |
| Neon accepted or replaced with a documented decision | Pass | Replaced by Supabase in [ADR-005](../../decisions/005-supabase-migration.md) |

## User decisions

1. **Transaction proof.** The controlled integration test is sufficient for AT-09 and Gate A. The deployed diagnostic stays read-only. This replaces the S01 contract's condition that the deployed Worker prove the transaction.
2. **Idempotency.** Deferred to S02 because it is part of the design: `specs.md` requires an `operationId` on repeatable mutations, and S02 includes operation idempotency. S01 has no mutations. S02 must include a retry test.
3. **Database.** Move from Neon to Supabase in a separate sprint before S02.

## Binding condition

Supabase has not been tested with Unwash. S01A must prove it before S02 or any feature table begins. S01's Neon results cannot be used as Supabase evidence.

## Capacity review

- Neon Free: 100 compute hours a month, an estimated 30 to 40 daily users at 70% of the allowance with one 15-minute session each.
- Supabase Free: no published compute-hour limit. Its limits include 500 MB of database storage and 5 GB of egress. Capacity for Unwash has not been measured.
- Recorded median Worker CPU was 2 to 5 ms against the 10 ms free limit. One post-idle `auth.me` sample used 12 ms. S01A must measure CPU again.

## Unresolved risks

- Supabase driver, connection mode, latency, and Worker CPU are unknown.
- Free Supabase projects can pause and have no automatic backups.
- S01's tests used the Neon project's default branch, named `production`. Separate environment databases do not exist yet.
