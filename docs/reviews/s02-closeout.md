# Sprint S02 Closeout Review

- **Sprint:** S02 — Data foundation
- **Review date:** 2026-12-23 (Pacific)
- **Result:** Accepted and closed
- **Acceptance authority:** Project owner approved the S02 contract, authorized both rollout steps separately, and authorized this closeout
- **Next permitted work:** S03 contract pass, with a separate instruction

## Result

The current Unwash database has the six foundation tables, a private migration history, and a Vercel runtime login limited to curriculum reads. The migration and test tooling works against disposable PostgreSQL, and the retry helper commits the operation and its receipt together. The former transaction probe was removed. The read-only diagnostic successfully used the limited login on the deployed site.

All S02 acceptance checks passed. See the [test and rollout report](../evidence/s02/test-report.md), [contract](../contracts/s02-contract.md), and [database runbook](../runbooks/s02-database.md).

## Physical schema review

| Table | Physical contract reviewed |
| --- | --- |
| `users` | Internal UUIDv7, unique Clerk subject, checked onboarding state, and optional deletion timestamp |
| `learning_profiles` | One profile per account, a separate track and pronunciation preference, track-scoped level references, and placement and pace checks |
| `tracks` | Distinct Mandarin Simplified and Traditional track keys |
| `levels` | Stable ordinals with keys scoped to a track, so level ranges cannot cross tracks |
| `curriculum_releases` | Track-scoped release versions and a database guard on published release updates and deletes |
| `operation_idempotency` | One receipt per user and operation ID, atomic result persistence, and indexed expiration |

The migration ledger is a seventh private table. RLS and grants restrict the application schema. The reviewed schema matches the requirements in [specification §6](../../specs.md#6-data-model) and clears the S02 schema review gate for later consumers.

## Definition of done

| Requirement | Result |
| --- | --- |
| Acceptance, tests, and build | The [merged CI run](https://github.com/ce13ry/unwash/actions/runs/51513965027) passed all 41 tests and the build. The report maps AT-01 through AT-12 to the evidence. |
| Live verification and failure states | The public health route passed, the anonymous database diagnostic was rejected, and the deployed diagnostic reached the database with the restricted login. The disposable suite exercised failures and retries. |
| Authorization and interface | The runtime account has curriculum reads and the existing protected diagnostic. S05 owns the authenticated account lifecycle. S02 adds no product UI. |
| Cost and safety | Reviewed the free-plan request and storage estimates and verified an encrypted archive and isolated restore. Live mutation traffic will need a cleanup cadence and storage measurements in the sprint that enables it. |
| Documentation and decisions | The roadmap, specification, runbook, and S02 decision register reflect the accepted implementation. |
| Open high-severity defects | None known in S02 scope. |

## Follow-ups

- **S04 and S06–S09** use the reviewed schema for curriculum publication, profile preferences, and placement flows when their contracts are approved.
- **S05** wires the Clerk webhook and lazy account provisioning and verifies identity and ownership behavior.
- **Before friends sign in**, make and verify a fresh encrypted application-schema archive and establish the recurring backup schedule. The shared Supabase project will serve as the eventual production database.

S02 is recorded as `Done`. S03 awaits separate authorization.
