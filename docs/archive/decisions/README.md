# Decision Records

This directory records material product and technical decisions without turning proposed mechanisms into accepted requirements. `features.md` remains authoritative for product behavior, `specs.md` for accepted technical constraints, and `milestone.md` for implementation scope and order.

## Status vocabulary

- **Proposed:** The current planning default. It must be validated by the sprint that depends on it and may change through a decision record.
- **Accepted:** Approved and binding until deliberately revised with evidence.
- **Superseded:** Replaced by a linked later decision; retained for history.
- **Deprecated:** Still present temporarily but must not be chosen for new work.
- **Rejected:** Evaluated and deliberately not selected.

Only an explicit user decision or an authorized sprint acceptance/closeout may promote a proposal to Accepted. Implementation convenience alone is not approval.

## Current decision register

This register mirrors `specs.md` Section 18. It does not silently change those statuses.

| Area | Current direction | Status | Required validation or owner |
| --- | --- | --- | --- |
| Web framework | React + Vite + React Router | Proposed | S01 walking-skeleton evidence |
| Future native framework | Expo + React Native | Proposed | Revisit only in the post-MVP mobile roadmap |
| Authentication provider | Clerk | Proposed | S01 token boundary and S05 account-flow evidence |
| API/client data layer | tRPC + TanStack Query | Proposed | S01 routing, bundle, and client-boundary evidence |
| Database/ORM | Supabase PostgreSQL + Drizzle | Accepted | [ADR-005](005-supabase-migration.md); verified in S01B |
| Audio storage | Cloudflare R2 | Accepted | [ADR-017](017-s04-pronunciation-delivery.md) |
| Curriculum authoring | Version-controlled files with validated imports | Accepted | [ADR-016](016-s04-curriculum-publication.md) |
| Repository architecture | Modular monolith in a pnpm workspace; Turborepo only if justified | Proposed | S01 workspace-friction evidence |
| v1 sign-in methods | Clerk email one-time code and Google | Accepted | `specs.md` Section 5 and Section 18 |
| HSK curriculum | Current HSK 3.0 scope, original Unwash heritage-speaker ordering, legacy crosswalk | Accepted | `features.md` Section 1 and `specs.md` Section 18 |
| Audio sourcing | Openly licensed human recordings with explicit readings, attribution and fluent/native review | Accepted | `features.md` pronunciation rule and `specs.md` Section 11 |
| Production hosting | Vercel Hobby, non-commercial use only | Accepted | [ADR-007](007-vercel-hosting.md); verified in S01B |
| Learning-day timezone | Save valid detection automatically, with manual fallback and server-owned local day | Accepted | [ADR-018](018-learning-day-timezone.md) |
| Release content delivery | Load release content from hash-checked R2 files, with the database copy as fallback | Accepted | [ADR-020](020-release-content-on-r2.md) |

## S01 records

These records set the S01 walking-skeleton boundary and the database decision made at its closeout.

| Record | Decision | Status | Remaining evidence |
| --- | --- | --- | --- |
| [ADR-001](001-worker-routing.md) | One Worker owns same-origin static assets and Hono/tRPC API routing | Superseded in part by ADR-007 | None for S01; see the [closeout review](../reviews/s01-closeout.md) |
| [ADR-002](002-clerk-verification-boundary.md) | Clerk session tokens are verified at the API boundary and yield only a subject | Accepted | None for S01; S05 owns the account flow |
| [ADR-003](003-database-candidate.md) | Neon HTTP is the first S01 database candidate | Superseded by ADR-005 | None; Neon evidence retained for history |
| [ADR-004](004-api-errors-and-request-ids.md) | Server-owned UUIDv4 request IDs and bounded error metadata | Accepted | None for S01 |
| [ADR-005](005-supabase-migration.md) | Supabase Postgres replaces Neon | Accepted | None; see the [closeout review](../reviews/s01a-s01b-closeout.md) |
| [ADR-006](006-supabase-connection.md) | Hyperdrive with `pg`, caching disabled | Superseded by ADR-008 | None; [Cloudflare results](../evidence/s01a/cloudflare-cpu.md) retained |
| [ADR-007](007-vercel-hosting.md) | Vercel Hobby replaces Cloudflare hosting | Accepted | None; see the [test report](../evidence/s01b/test-report.md) |
| [ADR-008](008-vercel-supabase-connection.md) | Reused `pg` pool through Supabase's transaction pooler | Accepted | Simultaneous use on the live site |

## S02 records

The project owner accepted these decisions in S02. The [closeout review](../reviews/s02-closeout.md) and [test report](../evidence/s02/test-report.md) record the verification.

| Record | Decision | Status | Remaining evidence |
| --- | --- | --- | --- |
| [ADR-009](009-s02-relational-foundation.md) | Track-scoped learning data and checked schema | Accepted | Curriculum and placement content in S04 and S07 |
| [ADR-010](010-s02-clerk-user-lifecycle.md) | Lazy Clerk provisioning and deletion tombstones | Accepted | S05 account and webhook behavior |
| [ADR-011](011-s02-operation-idempotency.md) | Transactional operation receipts with a 48-hour retry window | Accepted | Live write volume and cleanup cadence before enabling receipt-producing mutations |
| [ADR-012](012-s02-database-roles.md) | Private application schema and restricted API login | Accepted | Request-level access rules in the sprints that expose product data |
| [ADR-013](013-s02-migration-ledger.md) | Verified, manual migrations with a private ledger | Accepted | Compatibility checks for each future deployment |
| [ADR-014](014-s02-free-tier-backups.md) | Encrypted logical backups on the owner's Windows PC | Accepted | Fresh application-schema archive and recurring schedule before friend access |

## S03 records

The project owner approved the design foundation and fixture font delivery. See the [closeout review](../reviews/s03-closeout.md) and [verification report](../evidence/s03/verification.md).

| Record | Decision | Status | Remaining evidence |
| --- | --- | --- | --- |
| [ADR-015](015-s03-font-delivery.md) | Self-host pinned Inter and Noto Serif SC/TC subsets for the local teaching fixture, with Taiwan-oriented Traditional glyphs | Accepted | S04 evaluates broader font coverage and transfer with real curriculum |

## S04 records

The project owner accepted the publication and audio delivery decisions. See the [closeout review](../reviews/s04-closeout.md) and [verification report](../evidence/s04/verification.md).

| ADR | Decision | Status | Later evidence |
| --- | --- | --- | --- |
| [ADR-016](016-s04-curriculum-publication.md) | Immutable curriculum snapshots with an explicit active release per track | Accepted | Retrieval and storage checks before broad curriculum production |
| [ADR-017](017-s04-pronunciation-delivery.md) | Approved pronunciation clips served from an R2 custom domain | Accepted | Cache behavior under real traffic and a dedicated domain before wider launch |

## Open decisions already scheduled

These questions are not S00 implementation work. Resolve each in the named sprint before it can materially affect implementation.

| Question | Required by | Current planning default |
| --- | --- | --- |
| Curriculum author and pronunciation reviewer | S04 | Resolved: the project owner holds both roles |
| Diagnosis scoring rubric | S07 | No algorithm may be invented during UI work |
| Traditional-track production method and launch readiness | S04/S07 | Resolved: [converted from the Simplified release](../evidence/traditional-hsk-1-6-v3-review.md) and reviewed. Publication is pending |
| Initial data region and minimum-age policy | S22 | No child-directed positioning assumed |
| Repository workflow versus CMS | S04/S22 | Version-controlled imports for v1 |

## File naming and lifecycle

1. Copy `000-template.md` to the next zero-padded identifier, for example `001-database-provider.md`.
2. Keep one material decision per record.
3. Link evidence and affected authority sections.
4. When a decision changes, create a new record and mark the old record Superseded; do not erase history.
5. Update this register only in an authorized decision or sprint closeout pass.
