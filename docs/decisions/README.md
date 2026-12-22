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
| Database/ORM | Neon PostgreSQL + Drizzle | Proposed | S01 Gate A Neon-versus-Supabase decision |
| Audio storage | Cloudflare R2 | Proposed | S04 delivery/cost evidence |
| Curriculum authoring | Version-controlled files with validated imports | Proposed | S04 content-owner workflow evidence |
| Repository architecture | Modular monolith in a pnpm workspace; Turborepo only if justified | Proposed | S01 workspace-friction evidence |
| v1 sign-in methods | Clerk email one-time code and Google | Accepted | `specs.md` Section 5 and Section 18 |
| HSK curriculum | Current HSK 3.0 scope, original Unwash heritage-speaker ordering, legacy crosswalk | Accepted | `features.md` Section 1 and `specs.md` Section 18 |
| Audio sourcing | Free-quota TTS with explicit reading, mandatory fluent/native review, and self/volunteer replacements | Accepted | `features.md` pronunciation rule and `specs.md` Section 11 |
| Production hosting | Cloudflare Workers/static assets; no commercial dependence on Vercel Hobby | Accepted | `specs.md` Sections 2, 15, and 18 |

## Open decisions already scheduled

These questions are not S00 implementation work. Resolve each in the named sprint before it can materially affect implementation.

| Question | Required by | Current planning default |
| --- | --- | --- |
| Neon versus Supabase | S01/S02 | Neon remains provisional pending Gate A evidence |
| Hono and tRPC composition | S01 | Hono owns health/webhooks and mounts tRPC |
| Timezone editing policy | S10/S21 | Detect automatically; changes affect the next unassigned day |
| Curriculum author and pronunciation reviewer | S04 | Named owners required before content approval |
| Diagnosis scoring rubric | S07 | No algorithm may be invented during UI work |
| Traditional-track production method and launch readiness | S04/S07 | Model supports it; production method remains unresolved |
| Initial data region and minimum-age policy | S22 | No child-directed positioning assumed |
| Repository workflow versus CMS | S04/S22 | Version-controlled imports for v1 |

## File naming and lifecycle

1. Copy `000-template.md` to the next zero-padded identifier, for example `001-database-provider.md`.
2. Keep one material decision per record.
3. Link evidence and affected authority sections.
4. When a decision changes, create a new record and mark the old record Superseded; do not erase history.
5. Update this register only in an authorized decision or sprint closeout pass.
