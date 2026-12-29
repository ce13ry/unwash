# Sprints S01A and S01B Closeout Review

- **Sprints:** S01A — Supabase migration; S01B — Vercel hosting migration
- **Review date:** 2026-12-23
- **Result:** Accepted and closed, with one replaced criterion and one accepted test exception
- **Acceptance authority:** Explicit user instruction to close both sprints
- **Next permitted work:** S02 contract pass only, after the user authorizes it

## Changes accepted by the user

- **S01A CPU criterion.** Database requests exceeded the 10 ms Cloudflare limit occasionally. This was escalated, and the user chose to move hosting to Vercel, where the limit does not apply. See the [Cloudflare results](../evidence/s01a/cloudflare-cpu.md).
- **S01B concurrent check.** The user accepted an automated test of 20 simultaneous database checks, run against a test database, instead of 10 on the live site.

## Acceptance audit

| Criterion | Result | Evidence |
| --- | --- | --- |
| Migrations apply to a blank database | Pass | CI; also applied to Supabase |
| Write/read, rollback, and cleanup work on Supabase | Pass | Run on Supabase during S01A through its session pooler |
| Signed-in identity and database checks pass on the deployed site | Pass | S01B AT-04 |
| Missing or invalid sign-in is rejected; no secret in output | Pass | S01B AT-03, AT-10 |
| Tables are closed to Supabase's public data API | Pass | S01B AT-08 |
| No Neon or Cloudflare package, import, or binding in the application | Pass | S01B AT-09 |
| Requests stay reliable and connections settle | Pass | S01B AT-05, AT-06 |
| CI passes with database tests run | Pass | S01B AT-11 |

Details and limits are in the [S01B test report](../evidence/s01b/test-report.md).

## Definition of done

| Requirement | Result |
| --- | --- |
| Automated tests pass locally and in CI | Pass. The closeout pull request must also pass CI before merge |
| Primary flow and failure states checked | Pass. Failure states were tested automatically, not by breaking the live site |
| New user-owned data is authorized | Not applicable; no user-owned data is stored |
| Responsive and keyboard behavior | No interface change except one label |
| Free-tier impact | Reviewed in [ADR-007](../decisions/007-vercel-hosting.md); the request budget is now 23 per learner per day |
| Documentation and decision register | Updated |
| Known critical or high-severity defects | None known |

## Follow-ups

- **S02:**
  - Remove `s01_transaction_probe`.
  - Prove operation idempotency with a retry test.
  - Choose a database role with fewer privileges than `postgres`.
  - Decide whether Supabase's public roles should also lose default access to functions and sequences.
  - Define when migrations run, because merging to `main` deploys code but not database changes.
- **Before the first friend signs in:** choose a backup approach. Supabase Free has no automatic backups.
- **S05:** return users to the right page after Clerk sign-in or sign-out.
- **Launch:** Clerk production requires a domain the user owns.
- **Cleanup, needs separate approval:** the Cloudflare preview, its stored secrets, its Hyperdrive configuration, and the Neon project still exist.

## Closeout declaration

Sprints S01A and S01B are closed as `Done`. S02 has not begun.
