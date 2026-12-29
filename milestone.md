# Unwash Feature-Based Implementation Roadmap

## Using this archive

This roadmap records the phases, checks, and evidence from the original build. Its sequencing rules, gates, and prompt templates describe that process. Use [Product direction](docs/product.md) for current priorities and the [build chat prompt](docs/build-chat.md) for ongoing work. Use the [release checklist](docs/evidence/p5-release-checklist.md) for pending launch checks.

## 1. How to use this roadmap

### Solo-developer operating rules

- Optimize for a working end-to-end slice, not maximum parallel task count.
- Keep only one active implementation phase and one short-lived working branch at a time.
- A session may complete one checkpoint or part of a checkpoint; it must leave tests, a runnable flow, or a clearly recorded blocker.
- The developer reviews the product behavior and any material data/schema decision. Routine implementation and test-writing may be delegated to an agent.
- Prefer one concise phase closeout over repeated status documents. Preserve detailed acceptance criteria only where they protect security, data integrity, idempotency, accessibility, or user-visible behavior.

### Authority and change control

Use the following precedence when requirements conflict:

1. The user's current explicit decision.
2. Accepted product behavior in `features.md`.
3. Accepted technical decisions in `specs.md`.
4. The active phase's acceptance criteria.
5. Proposed technical mechanisms and examples.

Preserve product invariants, but question mechanisms when implementation evidence shows a better option. Material deviations must update the relevant document before implementation continues.

A material deviation includes:

- Changing authentication, database, hosting, API style, or mobile strategy.
- Changing a lesson, review, placement, milestone, or character-lifecycle rule.
- Changing the versioned curriculum format after content has been authored.
- Removing authorization, idempotency, transactional, accessibility, or retention protections.
- Expanding v1 scope into an item explicitly deferred by `features.md` or `specs.md`.

### Phase execution protocol

Only one phase may be active at a time. Within a phase, execute only one bounded checkpoint at a time:

1. **Contract pass:** Confirm assumptions, finalize relevant data/API/UI contracts, fixtures, and acceptance tests.
2. **Domain pass:** Implement and test framework-neutral rules and state transitions.
3. **Persistence/API pass:** Implement migrations, queries, transactions, authorization, validation, and API procedures.
4. **UI pass:** Implement the smallest complete user experience for the checkpoint.
5. **Verification pass:** Run automated tests, manually exercise the user flow, inspect responsive/accessibility behavior, and collect evidence.
6. **Checkpoint/closeout pass:** Update only the concise phase log, record decisions that materially affect the product, and stop.

Not every checkpoint needs all six passes. A prompt should name the phase and checkpoint it is allowed to perform. Detailed acceptance criteria below remain the source of truth, but agents should not create a separate closeout package for every checkpoint.

### Status vocabulary

- `Not started`: No implementation work accepted.
- `Contracting`: Assumptions and contracts are being finalized.
- `Implementing`: Approved implementation is in progress.
- `Verifying`: Scope is implemented and being tested/reviewed.
- `Blocked`: A named external decision or dependency prevents progress.
- `Done`: Acceptance criteria and the phase gate have passed.

### Global definition of ready

A phase may enter `Implementing` only when:

- Its user-visible end-to-end outcome is clear.
- Dependencies are `Done`.
- Included and excluded scope are understood.
- Relevant product rules are linked.
- Required schema/API decisions for that phase are recorded.
- Test fixtures and acceptance criteria are concrete.
- No unresolved decision could materially change the implementation.

### Global definition of done

A phase is `Done` only when:

- Every acceptance criterion passes.
- Required automated tests pass locally and in CI where available.
- The primary flow and specified failure/retry states are manually verified.
- New user-owned data is authorized and validated server-side.
- Responsive and keyboard behavior is checked for new UI.
- Free-tier/storage/request impact is reviewed when applicable.
- The concise phase log and decision register reflect the implementation.
- No known critical or high-severity defect remains.
- The closeout explicitly states that the next phase has not begun.

## 2. Product-wide guardrails

Every sprint must preserve these rules unless `features.md` is deliberately revised:

- The MVP is a mobile-first responsive web application.
- Account creation/sign-in is required before onboarding.
- Simplified and Traditional Mandarin are separate learning tracks.
- Script track and confirmed placement become locked when learning begins.
- Lessons introduce 5–10 new characters Monday–Saturday; Sunday is review-only.
- Only one scheduled lesson/review is available per local calendar day.
- Lesson progress persists at section checkpoints, not after every card.
- Lock-In Review requires three correct passes per new character within the current section.
- Practice never automatically demotes a character.
- Users retain control over manual re-queue decisions.
- Curriculum releases and already-assigned lesson items are immutable.
- Audio never autoplays and every published pronunciation is explicitly defined and human-reviewed.
- HSK 3.0 defines scope; Unwash controls the heritage-speaker teaching order.
- No XP, hearts, badges, leaderboards, or notification pressure is introduced. The optional [daily reminder](docs/superpowers/specs/2026-12-27-daily-reminder-design.md) follows this rule.
- Core learning behavior is available through the authenticated HTTP API for a future Expo client.

## 3. Roadmap overview

| ID | Work unit | Outcome | Depends on | Status |
| --- | --- | --- | --- | --- |
| S00 | Planning baseline | Decisions, references, and sprint protocol are versioned | — | Done |
| S01 | Technical walking skeleton | Web → auth-ready API → database path runs and is deployable | S00 | Done |
| S01A | Supabase migration | The walking skeleton runs on Supabase Postgres instead of Neon | S01 | Done |
| S01B | Vercel hosting migration | The walking skeleton runs on Vercel Hobby instead of Cloudflare | S01A code | Done |
| S02 | Data foundation | Initial relational schema, migrations, IDs, and test database are stable | S01A, S01B | Done |
| S03 | Design foundation | One responsive reference screen and reusable visual primitives are accepted | S00, S01 | Done |
| S04 | Curriculum vertical slice | Versioned content/audio pipeline publishes one reviewed lesson-week fixture | S02 | Done |
| P1 | Account and onboarding | Sign in, choose preferences, complete placement and learning plan, then lock the profile | S01-S04 | Done |
| P1-A | Account entry and preferences | Sign in and choose track/pronunciation | P1 | Done |
| P1-B | Placement diagnosis | Complete the versioned diagnosis and confirm a recommendation | P1-A | Done |
| P1-C | Learning plan | Select target, pace, and eligible milestone ranking | P1-B | Done |
| P1-D | Onboarding lock | Commit the profile atomically and route the user into learning | P1-C | Done |
| P2-A | Home and daily assignment | Show canonical Home state and create one stable local-day lesson | P1-D | Done |
| P2-B | Lesson checkpoints | Support exit, resume, backward navigation, and stable assignment | P2-A | Done |
| P2-C | Warmup | Review the previous two days once and support manual re-queue | P2-B | Done |
| P3 | Core learning loop | Teach the daily bundle, verify recognition, read in context, and complete the lesson and milestones | P2-C | Done |
| P3-A | Teaching cards | Teach new characters with reviewed pronunciation/audio and Already Know replacement | P2-C | Done |
| P3-B | Lock-In Review | Enforce three correct recognition passes with a local reducer | P3-A | Done |
| P3-C | Context and completion | Mark unknown spans, commit lifecycle changes atomically, and complete the day | P3-B | Done |
| P3-D | Milestone achievement | Trigger one practical achievement moment at the correct boundary | P3-C | Done |
| P4-A | Today's practice | Run repeatable single-pass practice for current-day characters | P3-D | Done |
| P4-B | Library practice | Add all-character practice and learned-character browsing/filtering | P4-A | Done |
| P4-C | Difficulty correction | Detect repeated misses and present a controlled manual decision | P4-B | Done |
| P4-C1 | This Week's Flashcards | Replace the daily deck with one for the whole week | P4-C | Done |
| P4-D | Sunday review/report | Review the week and save an immutable weekly report | P4-C1 | Done |
| P4-E | History and settings | Add activity history and safely permitted preference changes | P4-D | Done |
| P5 | Release readiness | Complete accessibility, security, observability, recovery, capacity, content, and full-story verification | P4-E | Verifying |
| S22 | Production readiness | The complete MVP is accessible, secure, observable, recoverable, and capacity-tested | S16–S21 | Verifying |

The phase IDs describe dependency order, not calendar duration. Each phase may span multiple agent sessions. The detailed S05-S22 specifications below are retained as acceptance references and grouped into the phases above; they are not separate mandatory documentation or branch boundaries.

## 4. Decision and ambiguity register

These are planning inputs, not permission to silently invent product behavior.

| Decision | Required by | Default for planning | Resolution evidence |
| --- | --- | --- | --- |
| Neon vs. Supabase | S01A | Resolved: Supabase, by user decision | [ADR-005](docs/decisions/005-supabase-migration.md); runtime evidence in the [S01B test report](docs/evidence/s01b/test-report.md) |
| Hono + tRPC composition | S01 | Hono routes health/webhooks and mounts tRPC | Minimal deployed API and bundle/complexity review |
| Timezone editing policy | S10, S21 | Save valid detection automatically and ask only when detection or validation fails. Later changes apply to the next unassigned day. | Accepted in [ADR-018](docs/decisions/018-learning-day-timezone.md) |
| Curriculum owner/reviewer | S04 | Resolved: the project owner holds both roles | [S04 closeout](docs/reviews/s04-closeout.md) |
| Diagnosis scoring | S07 | No algorithm may be invented during UI implementation | Versioned rubric tested against example personas |
| Traditional track production | S04/S07 | Schema supports it; launch inclusion is unresolved | Content-quality and reviewer decision |
| Data region and minimum age | S22 | No child-directed positioning assumed | Written launch policy and privacy review |
| Admin/CMS need | S04/S22 | Version-controlled imports for v1 | Confirm content owner can use repository workflow |
| Canva reference artifact | S03 | Directional only | Exported snapshot plus reference note in repository |

## 5. Validation gates

### Gate A — Architecture accepted

Occurs after S01. Requires:

- A deployed static web client can call the Worker API.
- Clerk-compatible token verification is proven with a test identity or isolated fixture.
- A real transaction reaches the candidate Postgres provider through Drizzle.
- Retry/idempotency and an authorization failure are demonstrated.
- Cloudflare CPU/request behavior and database wake-up latency are recorded.
- Neon is accepted or replaced with a documented decision.

No broad feature implementation begins before Gate A passes.

**Result (2026-12-23):** Accepted with the retry/idempotency demonstration deferred to S02, and on condition that S01A proves Supabase before S02 begins. See the [Gate A review](docs/evidence/s01/gate-a-review.md).

### Gate B — Design and content foundation accepted

Occurs after S03 and S04. Requires:

- The Canva reference is stored and labeled non-authoritative.
- The representative responsive screen captures the desired mood without copying dimensions blindly.
- Curriculum schemas validate a small real fixture.
- Every sample audio item has explicit numbered Pinyin and approval status.
- At least one difficult/polyphonic example passes human review.
- Traditional/Pinyin and Traditional/Zhuyin layout risks have been exercised, even if Traditional content is not yet launch-ready.

No large-scale content authoring begins before Gate B passes.

**Result (2026-12-25):** Accepted by the project owner. Wider curriculum production still needs a separate decision. macOS, iOS and Android layout checks are deferred until before launch. See the [S04 closeout](docs/reviews/s04-closeout.md).

### Gate C — Onboarding accepted

Occurs after P1. Requires a new account to complete the full flow, resume interruptions, receive deterministic placement, rank only eligible milestones, and enter learning with locked fields.

### Gate D — Core learning loop accepted

Occurs after S16. Requires one complete Monday–Saturday vertical slice, including resume/back behavior, lifecycle changes, Already Know replacement, completion, and milestone idempotency.

**Result (2026-12-25).** The project owner accepted Gate D and closed P3. The automated Monday–Saturday transit loop passed on disposable PostgreSQL. It exercised rewind and resume, Already Know replacement, re-queue and reassignment, ordinary completion, rollback at the final award, and milestone idempotency. Chromium verified the ordinary and achievement endings.

### Gate E — MVP release candidate accepted

Occurs after P5. Requires all v1 flows, launch policies, operational checks, and full-story browser verification.

## 6. Phase checkpoints and acceptance references

The five phases in the overview are the only active planning units for the remaining MVP. Each phase has a short execution brief below; the former S05-S22 sections remain detailed acceptance references for agents when they reach the corresponding checkpoint. Do not create a separate branch, closeout review, or planning session for every reference item unless a decision or risk genuinely requires it.

### S00 — Planning baseline

**Outcome:** The project has a stable planning source, reference inventory, decision process, and progress mechanism.

**Includes**

- Confirm `features.md`, `specs.md`, and this file as working authorities.
- Export the beta Canva composite to `docs/references/beta-ui-v1.png` when the source file is available.
- Add `docs/references/ui-reference.md` stating what the image does and does not authorize.
- Create `docs/decisions/` and a concise decision-record template.
- Record accepted versus provisional stack decisions.

**Excludes**

- Application scaffolding.
- Pixel-perfect design work.
- Resolving every later product question.

**Bounded passes**

1. Inventory documents and missing reference assets.
2. Confirm decision statuses and unresolved questions.
3. Add reference/decision templates.
4. Review this roadmap for coverage and accept it.

**Acceptance criteria**

- Every sprint has a dependency, outcome, exclusions, tests/evidence, and stop gate.
- The UI reference is explicitly non-binding.
- No empty or contradictory authority file remains.
- The next permitted action is S01 contract work only.

**Evidence:** Document links and accepted review note.

**Stop gate:** S00 must be accepted before any S01 work begins. After acceptance, stop; the next permitted action is the S01 contract pass only, and acceptance of S00 does not authorize S01 implementation.

---

### S01 — Technical walking skeleton

**Outcome:** A minimal production-shaped request travels from the web app through authenticated API infrastructure to Postgres and back.

**Includes**

- pnpm workspace with `apps/web`, `apps/api`, and shared configuration.
- React/Vite shell and Cloudflare Worker/Hono API.
- tRPC health and authenticated `me`-style procedure.
- Candidate Postgres provider connection through Drizzle.
- Environment validation without exposing secrets.
- CI for format, lint, typecheck, unit test, and production builds.
- Minimal preview/deployment instructions.

**Excludes**

- Product screens beyond a diagnostic shell.
- Final user tables beyond what the spike needs.
- Curriculum and lesson behavior.
- Turborepo unless measured workspace friction justifies it.

**Contract decisions**

- Worker routing and same-origin `/api` shape.
- Clerk token-verification boundary.
- Database driver and transaction support in Workers.
- Error envelope and request ID format.

**Acceptance criteria**

- Static web app loads on a narrow and desktop viewport.
- Public health request succeeds.
- Missing/invalid authentication is rejected consistently.
- Authenticated request returns only the caller's test identity.
- A transactional test write/read/rollback succeeds.
- Secrets do not appear in client output or logs.
- CI fails on a deliberately demonstrated type/test failure and passes after restoration.

**Tests/evidence**

- API unit test, database integration test, and one browser smoke test.
- Recorded Worker CPU/request and database cold/warm behavior.
- Gate A decision record, including Neon versus Supabase conclusion.

**Stop gate:** Do not build feature tables or onboarding UI until Gate A passes.

---

### S01A — Supabase migration

**Outcome:** The S01 walking skeleton runs on Supabase Postgres with the same behavior, and Neon is no longer used by the application.

**Includes**

- A Supabase project for non-production use, created by the user or with explicit approval.
- Replacement of the Neon driver inside the existing database adapter, keeping Drizzle and committed SQL migrations.
- Conversion of the disposable transaction probe and its integration test.
- Preview secret update and redeployment, when that pass is explicitly authorized.
- Closing Supabase's own data API access to application tables.
- Updated environment examples, runbook, and provider evidence.

**Excludes**

- S02 schema, user tables, or operation-idempotency implementation.
- Supabase Auth, Storage, Realtime, Edge Functions, or direct client database access.
- Production deployment and product UI.
- Deleting the Neon project without separate user approval.
- Data migration; only the disposable probe table exists.

**Contract decisions**

- Driver and connection mode from Cloudflare Workers, including connection cleanup.
- Transaction approach that S02 will inherit.
- How local, preview, and production databases stay separate within the plan's project limit.
- Handling of free-project pausing, and the backup approach required before real user data exists.

**Acceptance criteria**

- The committed migration applies to a blank Supabase database.
- The controlled integration test proves write/read, rollback, and cleanup against Supabase.
- The deployed preview passes the signed-in identity and read-only database checks.
- Missing or invalid authentication is still rejected, and no secret appears in client output or logs.
- Application tables cannot be read or written through Supabase's data API with a public key.
- No Neon package, import, or binding value remains in the application.
- Worker CPU stays within the 10 ms free limit across the recorded samples, or the result is escalated to the user.
- CI passes.

**Tests/evidence**

- Unit and live integration tests, preview smoke test, and secret scan.
- At least five post-idle and five warm authenticated database samples, with individual CPU and wall times.
- Results linked from ADR-005.

**Stop gate:** S02 cannot begin until S01A is Done. If Supabase fails a criterion, stop and return to the user with the evidence.

**Change (2026-12-23):** The 10 ms Worker CPU criterion was not met and was escalated. The user chose to move hosting to Vercel. S01A's remaining checks run in S01B, and both sprints close together.

---

### S01B — Vercel hosting migration

**Outcome:** The walking skeleton runs on Vercel Hobby with the same behavior, connected to Supabase, and Cloudflare no longer hosts the application.

**Includes**

- One Vercel project for the web app and API on one origin, deployed automatically from `main`.
- A reused database pool through Supabase's transaction pooler, with certificate verification.
- The S01A checks that still apply.

**Excludes**

- S02 schema, product UI, launch, a custom domain, and Clerk production setup.
- Deleting Cloudflare or Neon resources without separate user approval.

**Acceptance criteria**

- All tests in the [S01B contract](docs/contracts/s01b-contract.md) pass.

**Stop gate:** S02 cannot begin until S01A and S01B are Done.

---

### S02 — Data foundation

**Outcome:** Core identity, curriculum-release, user-state, and idempotency conventions exist as executable migrations rather than conceptual prose.

**Includes**

- ID, timestamp, enum, naming, deletion, and migration conventions.
- Initial Drizzle schema for users, learning profiles, tracks, levels, curriculum releases, and operation idempotency.
- Clerk webhook/lazy `ensureUser` contract, with implementation deferred to S05 if appropriate.
- Database test utilities and deterministic fixtures.
- Migration apply/rollback development workflow.

**Excludes**

- Full lesson/practice schema before the corresponding contracts are reviewed.
- Production curriculum import.
- Direct client access to database tables.

**Acceptance criteria**

- A blank database migrates to the expected schema.
- Constraints reject duplicate Clerk identities and invalid enum/state values.
- Test isolation works without shared mutable user data.
- Repeating an operation with the same operation ID applies it exactly once, proven by a retry integration test (deferred from Gate A).
- Migration history is committed and reproducible.
- Schema does not embed Simplified/Traditional as a mere display toggle.

**Tests/evidence:** Schema tests, migration smoke test, and schema diagram or table inventory.

**Stop gate:** Review physical schema against `specs.md` before S04–S06 use it.

---

### S03 — Design foundation

**Outcome:** A small accessible design system reproduces the reference's mood and supports real Chinese content responsively.

**Includes**

- Semantic tokens for paper, charcoal, jade, missed/unknown red, borders, spacing, radii, type, and motion.
- Selected interface and Chinese font stacks with documented licensing/loading/fallbacks.
- Base button, card, writing grid, audio control, progress indicator, character display, focus treatment, and page shell.
- One representative teaching-card screen using realistic Simplified/Pinyin and Traditional/Zhuyin fixtures.
- Reduced-motion and contrast/touch-target checks.

**Excludes**

- Implementing every Canva screen.
- Treating exact Canva sizes, typography, or layout as requirements.
- Building product state or API behavior.

**Reference interpretation**

- Preserve warmth, character prominence, quiet density, paper/jade/charcoal direction, and restrained scholarly motifs.
- Reconsider small text, color-only feedback, undersized Already Know action, and “Weekly Streak” language.

**Acceptance criteria**

- Components remain usable at 320 CSS pixels wide and at 200% text zoom where applicable.
- Keyboard focus is visible and controls have accessible names.
- Red/green states are distinguishable without color alone.
- Long readings, Zhuyin, and Traditional fixtures do not break layout.
- Reviewer accepts the general feeling without requiring pixel similarity.

**Tests/evidence:** Component tests, accessibility scan, and screenshots at representative viewports.

**Stop gate:** Freeze only semantic tokens and primitive APIs needed by upcoming sprints; visual refinement remains allowed.

---

### S04 — Curriculum and pronunciation vertical slice

**Outcome:** A versioned, validated curriculum fixture can be imported and can support one coherent onboarding-to-weekly-review vertical slice.

**Includes**

- Zod/JSON source schemas for releases, tracks, levels, characters, readings, compounds, sentences/spans, milestones, audio manifests, diagnosis items, and legacy HSK crosswalks.
- Explicit HSK 3.0 provenance and rights-review record.
- Original Unwash ordering fields separate from HSK scope.
- A small representative dataset sufficient for diagnosis samples and at least one lesson week.
- Pre-release selection of openly licensed human recordings with explicit numbered Pinyin, attribution, content-hashed filenames and no runtime source credentials.
- Human pronunciation review workflow and approval metadata.
- Transactional immutable-release import and diff/validation report.

**Excludes**

- Full HSK curriculum production.
- Runtime content generation.
- Publishing unreviewed audio.
- Assuming the Traditional dataset is complete merely because the schema supports it.

**Acceptance criteria**

- Invalid references, duplicate stable IDs, missing primary readings, bad sentence spans, and unapproved audio fail validation.
- Reimport of the same release is idempotent or safely rejected.
- Published releases cannot be mutated in place.
- The fixture covers polyphonic, neutral-tone, long-compound, Traditional, and Zhuyin examples.
- A reviewer can reproduce the content diff and audio approval trail.
- Recording selection and approval stay outside production. Any future synthesis needs separate approval and hard free-quota enforcement.

**Tests/evidence:** Schema fixtures, import transaction test, audio manifest report, reviewer sign-off, Gate B decision.

**Stop gate:** Do not scale content production until Gate B passes.

---

### S05 — Account entry

**Outcome:** A user can sign in using email one-time code or Google and reliably enter a protected, branded application shell.

**Includes**

- Clerk React integration for email code and Google only.
- Protected route shell, signed-out entry, loading/error states, sign-out, and session expiry behavior.
- Idempotent local-user creation through verified webhook plus `ensureUser` fallback.
- Minimal account menu and privacy-conscious logging.

**Excludes**

- Passwords, Apple, MFA, organizations, anonymous learning, and profile customization.
- Onboarding questions beyond routing to the first incomplete step.

**Acceptance criteria**

- Both accepted sign-in methods reach the same local account.
- Signed-out users cannot access protected routes or APIs.
- Delayed/duplicated webhooks do not duplicate users or block entry.
- Refresh and a second browser tab resolve session state correctly.
- Sign-out removes protected content and cached user-owned queries.

**Tests/evidence:** Clerk-supported test flow, webhook signature/retry tests, protected-route browser test.

**Stop gate:** Review account lifecycle and error copy before collecting onboarding data.

---

### S06 — Track and pronunciation preferences

**Outcome:** A signed-in user can select a Mandarin track and pronunciation display and resume that onboarding step.

**Includes**

- Simplified or Traditional track selection.
- Pinyin or Zhuyin preference.
- One question/task per screen pattern and onboarding progress shell.
- Persisted, server-validated draft profile.

**Excludes**

- Starting learning or permanently locking the track.
- Converting content between tracks at display time.
- Diagnosis scoring.

**Acceptance criteria**

- Refresh and sign-in on another device restore the selections.
- Only supported track/pronunciation combinations are accepted.
- No learning state exists merely from choosing preferences.
- Back/forward navigation preserves valid progress without skipping required steps.

**Tests/evidence:** Validation/unit tests and browser resume test.

**Stop gate:** Confirm how the required Traditional launch curriculum will be produced and reviewed before presenting the track as selectable outside controlled fixtures.

---

### S07 — Placement diagnosis

**Outcome:** A user completes a finite, versioned three-step diagnosis and confirms a deterministic recommended starting level.

**Includes**

- HSK self-estimate with “I don't know.”
- Practical reading questions.
- Edge sentences with per-character unknown selection.
- Versioned scoring rubric and diagnosis content.
- Recommended result, explanation, and confirmation.
- Raw responses retained for audit/evaluation.

**Excludes**

- Framing placement as a grade.
- Retaking after learning begins.
- Adaptive ML or opaque scoring.
- Complete production question bank beyond the validated slice.

**Contract gate before implementation**

- Define item counts, scoring weights, band boundaries, insufficient-evidence behavior, and representative personas.

**Acceptance criteria**

- Identical answers and content version produce the same recommendation.
- Unknown-character selections are unambiguous and keyboard accessible.
- Progress accurately reflects remaining items.
- Interrupted diagnosis resumes without losing accepted answers.
- Boundary fixtures exercise every recommended level and “I don't know.”
- User explicitly confirms before placement becomes selected; it is not yet locked until learning starts.

**Tests/evidence:** Scoring unit suite, fixture personas, API authorization tests, end-to-end diagnosis flow.

**Stop gate:** Product/curriculum owner accepts the scoring rubric and sample outcomes.

---

### S08 — Learning plan and milestone ranking

**Outcome:** A placed user selects target range, daily pace, and a complete priority order of eligible real-world milestones.

**Includes**

- Target HSK range validation against confirmed start.
- Daily bundle size from 5–10.
- Eligibility filtering below start and above target.
- Accessible milestone reordering with pointer and keyboard controls.
- Server-side rank uniqueness and completeness.

**Excludes**

- Learning-state lock until final confirmation in S09.
- Changing past assignments when priorities later change.
- Optional/omitted eligible milestones.

**Acceptance criteria**

- Invalid ranges and bundle sizes are rejected server-side.
- Every eligible milestone appears exactly once in the saved ranking.
- Assumed-mastered and out-of-scope milestones are not rankable.
- Reordering persists across refresh/device.
- The UI explains that priority changes order, not ultimate coverage.

**Tests/evidence:** Eligibility/ranking property tests, keyboard reorder test, onboarding browser flow.

**Stop gate:** Review eligible milestone content for the representative range.

---

### S09 — Onboarding completion and profile lock

**Outcome:** A user can review and commit onboarding, after which the application reliably routes to learning and enforces locked v1 fields.

**Includes**

- Onboarding state machine and incomplete-step routing.
- Atomic final confirmation of track, placement, target, pace, and priorities.
- `learning_started_at` and immutability enforcement.
- Recovery from retried final submission.

**Excludes**

- A second track, placement reset, or diagnosis retake.
- Account deletion implementation.

**Acceptance criteria**

- Final submission is atomic and idempotent.
- Track and placement cannot be changed through UI or API afterward.
- Bundle size remains editable later.
- Partially onboarded accounts never receive lessons.
- Completed accounts cannot be routed back into editable diagnosis.
- Full S05–S09 flow passes Gate C.

**Tests/evidence:** State-transition tests, concurrent/retry integration test, full onboarding browser test.

**Stop gate:** Gate C review; freeze onboarding API v1 shapes unless a recorded migration is made.

---

### S10 — Home and canonical local learning day

**Outcome:** The signed-in learner sees accurate progress, weekly activity, and the correct daily lesson/review action for their stored timezone.

**Includes**

- Timezone detection/confirmation policy and server-derived local date.
- Progress card, learned/target counts, prioritized milestone nodes, and next-milestone remainder.
- Monday–Sunday activity strip.
- Today action states: Start, Resume, Completed with server-derived next unlock, or Sunday Review.
- This Week's and All Flashcards entry points.
- Settings icon placement.

**Excludes**

- Full calendar expansion and settings behavior until S21.
- Client-authoritative completion/countdown.
- “Weekly Streak” pressure language.

**Acceptance criteria**

- Day/weekday and next unlock are correct around midnight and DST fixtures.
- Browser clock manipulation cannot unlock another lesson.
- No-data/loading/error/empty states are usable.
- Progress reflects server state, not cached guesses.
- Home is responsive and meets the accepted design direction.

**Tests/evidence:** Timezone/DST unit tests, home API integration tests, viewport/accessibility browser test.

**Stop gate:** Verify the effective-day rule before enabling timezone edits in S21. The initial timezone policy is accepted in [ADR-018](docs/decisions/018-learning-day-timezone.md).

#### P2-A implementation contract

- **Scope.** Implement server-owned Home data and first-open daily assignment for completed P1 accounts. Use the released transit fixtures locally. Home may show the Sunday review state and reserved feature entry points. Section checkpoints, teaching, warmup, flashcards, Sunday review mechanics, and timezone edits belong to their later checkpoints.
- **API.** `home.getDashboard` reads readiness, server-derived local day and next unlock, weekly activity, progress, and the current action. `home.setInitialTimezone` validates the IANA zone and saves it only when unset, with a UUIDv7 operation receipt. Competing first-time requests converge on the saved zone. `lesson.getToday` is an authenticated first-open mutation with a UUIDv7 operation ID. The input cannot select a date, timezone, curriculum release, or another learner. A matching retry returns its original result across midnight.
- **Assignment.** Use `lesson_instances` with unique `(user_id, local_date)` and immutable ordered `lesson_items`. In one transaction, lock the active learner, check readiness and timezone, reuse an existing assignment, or pin the active same-track release and select candidates within the locked range and pace. Order by saved milestone priority, re-queue priority, curriculum rank, then character ID. Keep prior assignments stable through release activation and ranking changes. Follow [ADR-011](docs/decisions/011-s02-operation-idempotency.md) and [ADR-016](docs/decisions/016-s04-curriculum-publication.md).
- **Empty states.** Sunday offers the review state without assigning new characters. A missing active release returns curriculum unavailable. An empty eligible queue returns no new characters without creating a completed day. A short queue can yield a smaller bundle. Home reports completed activity from persisted state.
- **Fixtures.** Exercise an HSK 1–2 learner at pace five and a separate test ranking with multiple milestones. Cover a missing or invalid timezone, Saturday-to-Sunday midnight, stale or untrusted client input, simultaneous starts, a lost-response retry across midnight, a release switch, and empty or short queues. Use `America/Los_Angeles` for a 23-hour day from `2026-03-08T08:00Z` to `2026-03-09T07:00Z` and a 25-hour day from `2026-11-01T07:00Z` to `2026-11-02T08:00Z`. Check signed-out and incomplete accounts, rollback, keyboard operation, and narrow mobile layout.
- **Readiness.** P1 is merged with green CI. P2-A development uses disposable PostgreSQL and locally activated reviewed releases. Shared rollout and Traditional launch readiness remain separate release work.

**P2-A verification (2026-12-25).** Both owner-reviewed transit releases were activated on disposable PostgreSQL 17.12. The restricted-role integration suite verified readiness, read-only Home, timezone write races, DST and midnight, assignment concurrency and replay, release switches, ranked selection, short and empty queues, and rollback. The seven Chromium checks included keyboard start, 320 px layout, axe, refresh, lost-response retry, a second tab, and the server countdown. Formatting, lint, typecheck, 93 repository tests, and the Vercel build smoke test passed. The build ran outside the Windows sandbox because esbuild could not read a workspace ancestor inside it.

---

### S11 — Daily lesson assignment, exit, resume, and backward navigation

**Outcome:** A Monday–Saturday lesson is assigned once, remains stable, and obeys section-level checkpoint/navigation rules.

**Includes**

- `lesson_instances`, immutable lesson items, section checkpoints, and operation idempotency.
- Lazy first-open assignment transaction.
- Stable ordering by milestone priority, re-queue priority, curriculum order, and tie-breaker.
- Exit warning and resume at beginning of current section.
- Backward-navigation warning and transactional discard of later progress.
- One lesson per user/local date across tabs/devices.

**Excludes**

- Full UI content for each section; use clear placeholders where later sprints attach features.
- Midnight cron assignment.
- Persisting in-section card position.

**Acceptance criteria**

- Concurrent starts create one lesson and one assignment set.
- Curriculum/priority changes do not mutate an assigned lesson.
- Exit loses only current-section transient state.
- Back navigation discards exactly the affected later checkpoints after confirmation.
- Completed lessons cannot restart or assign replacements.
- Empty eligible queue has a defined completion/no-content state.

**Tests/evidence:** Transaction/concurrency tests and multi-tab exit/resume browser test.

**P2-B verification (2026-12-25).** The current section records the boundary of the completed section sequence. Checkpoint changes lock the learner and validate the expected revision in the same transaction as the receipt. Disposable PostgreSQL verified concurrent completion, stale and unconfirmed moves, rewind from Read through Review to Learn, completed-lesson rejection, and unchanged assignment items. Chromium verified exit and back confirmations, resume after refresh, keyboard navigation, and second-tab reconciliation. Formatting, lint, typecheck, 94 repository tests, eight browser checks, and the Vercel build smoke test passed.

**Stop gate:** Review state diagram and transaction boundaries before teaching behavior is added.

---

### S12 — Two-day warmup

**Outcome:** The lesson begins with each eligible character from the previous two days exactly once, with controlled manual re-queue.

**Includes**

- Eligibility query across local dates and learned/already-known items.
- Familiar reveal/audio pattern.
- Manual “send back to To-Learn” decisions.
- One section-completion mutation with idempotent lifecycle events.

**Excludes**

- Got-it scoring, pass counts, or automatic demotion.
- Characters outside the previous two learning days.

**Acceptance criteria**

- Eligible characters appear once with no duplicates.
- Re-queued items receive the defined bounded priority boost.
- Repeated completion requests do not duplicate events.
- Empty warmup advances cleanly.
- Leaving mid-warmup restarts the warmup section.

**Tests/evidence:** Date-boundary eligibility tests, re-queue transaction test, browser flow.

**P2-C verification (2026-12-25).** Warmup uses the two preceding calendar dates of the assigned lesson in the stored timezone. The Monday DST fixture included Saturday and excluded Friday. PostgreSQL also verified learned and Already Known eligibility, duplicate history, immutable warmup references, rollback, matching and conflicting retries, and one re-queue effect per character after rewind. In an unranked transit queue, both manually re-queued characters filled the first two slots of the next assignment and their boosts were consumed. Chromium verified keyboard reveal and manual audio, 320 px layout and axe, in-section restart after exit, and a lost-response retry.

**Stop gate:** Confirm re-queue placement feels “near the front” with representative queues.

---

### S13 — Learn new characters and Already Know replacement

**Outcome:** Users can learn the assigned bundle through pronunciation-first teaching cards and replace characters they already know without consuming a daily slot.

**Includes**

- Explicit Pinyin/Zhuyin, reviewer-approved manual audio, writing grid, English gloss, common compounds, and optional example sentence.
- Card progress and Next behavior.
- Already Know state transition to learned, later-review eligibility, and atomic replacement assignment.
- Replacement chain audit and finite no-more-content handling.

**Excludes**

- Compound audio and sentence TTS.
- Runtime-generated examples.
- Handwriting/stroke order.

**Acceptance criteria**

- Audio never autoplays and selected reading matches displayed pronunciation.
- Already Know immediately removes the item from later lesson sections, schedules verification reviews, and pulls exactly one eligible replacement.
- Retries/double taps cannot learn or replace twice.
- Replacement does not exceed the selected daily count.
- Example sentences remain optional and accessible.
- Missing/unapproved audio prevents curriculum publication rather than failing during a lesson.

**Tests/evidence:** Replacement transaction/concurrency tests, audio interaction tests, responsive teaching-card review.

**P3-A verification (2026-12-25).** Both reviewed transit releases were validated against local audio bytes and activated on disposable PostgreSQL 17.12. PostgreSQL covered authorization, rollback, matching and conflicting retries, concurrent replacement, the pinned queue and locked HSK range, durable replacement chains, verification warmup, and exhaustion. Three Chromium checks used the real local API with fixture sign-in and verified keyboard playback of approved audio, Pinyin and Zhuyin, 320 px layout and axe, exit and refresh, a lost response, concurrent tabs, and rewind after exhaustion. Nine existing browser regression checks, the 100 repository tests, typecheck, lint, and the Vercel build smoke test passed. Run the live browser checks with `TEST_DATABASE_URL` set to disposable loopback PostgreSQL and `corepack pnpm --filter @unwash/web test:p3-browser`.

**Teaching-card review.** The updated 320 px lesson captures follow the beta reference's Home and title placement, compact pronunciation pill, large centered writing grid, full-width Next button, and secondary Already Know action. The screen also shows the actual assigned card count, retains section navigation for rewind, and offers an on-demand sentence when the pinned curriculum has one. [Simplified Pinyin 车 with the example collapsed](docs/evidence/p3-a/simplified-teaching.png), [Traditional Zhuyin 車 with the example open](docs/evidence/p3-a/traditional-teaching.png), and [Traditional 兒 without an example](docs/evidence/p3-a/optional-example-absent.png).

**Curriculum gap.** P2's queue includes supporting characters such as 兒 that have approved readings and glosses but no reviewed compound links. Learn omits the empty list for these assignments. Compound coverage for every assignable card requires reviewed curriculum additions or a decision to narrow assignment eligibility.

**Stop gate:** Human review representative teaching cards before continuing to recognition testing.

The project owner authorized P3-B after the updated S13 captures were provided. The supporting-character compound coverage issue is still open.

---

### S14 — Lock-In Review

**Outcome:** Each non-skipped new character must receive three correct recognition passes through a fair round-based rotation before the section can complete.

**Includes**

- Bare front, deliberate reveal, and revealed pronunciation/audio/gloss.
- Missed and Got it controls.
- Pure reducer/queue algorithm with per-item `pass_count` held only in the active client section.
- Single idempotent completion checkpoint after all items reach three.

**Excludes**

- Server call for every answer.
- Persisting partial pass counts.
- Penalizing or resetting pass count on Missed.

**Acceptance criteria**

- Got it increments only that item to a maximum of three.
- Missed leaves pass count unchanged and moves item to the back.
- Cleared items leave the queue; repeats occur only naturally when few items remain.
- Refresh/exit restarts the entire Lock-In section as warned.
- Completion cannot occur until all applicable items reach three.
- Already Known items never appear.

**Tests/evidence:** Exhaustive reducer tests including one-card and repeated-miss cases, keyboard/screen-reader interaction test.

**P3-B verification.** The local reducer passed exhaustive reachable-state checks for decks of one to three cards and three-round checks for five and ten cards. PostgreSQL verified that Review uses the pinned bundle, excludes Already Known characters, and advances with one authenticated checkpoint whose retries respect rewind and stale revisions. Chromium walked both bundle sizes, exercised keyboard focus and accessible names, checked narrow layout and axe, verified deliberate playback, restarted after refresh and exit, retried a lost completion reply, and covered the empty bundle. All 107 repository tests and 14 browser checks passed, along with lint, typecheck, and the Vercel smoke build. The project owner accepted functionality and authorized P3-C, setting visual tweaks aside. Native screen-reader verification remains open. [Five-card front](docs/evidence/p3-b/five-card-front.png) and [ten-card reveal](docs/evidence/p3-b/ten-card-revealed.png).

**Stop gate:** Review interaction pacing with the representative bundle size of 5 and 10.

---

### S15 — In-context reading and ordinary lesson completion

**Outcome:** Users mark unknown characters in curated sentences, atomically update character lifecycle, view a concise summary, and complete the day.

**Includes**

- Approximately three curated sentences constrained by today's and previously learned characters.
- Character-span selection reserved for unknown marking; red plus underline treatment.
- Finish transaction: selected eligible characters re-queue, unselected applicable new characters become learned.
- Summary of covered characters and preferred pronunciation.
- Completed Home state and next-unlock instant.

**Excludes**

- Character-tap audio in sentences.
- Dense performance statistics.
- Milestone celebration, added in S16.

**Acceptance criteria**

- Selection is reversible before Finish and accessible without relying on color.
- Sentence spans map correctly for punctuation and repeated characters.
- Finish commits lifecycle changes, lesson completion, events, and activity atomically.
- Retry cannot duplicate learning/re-queue events.
- Already Known items remain learned and are represented appropriately in summary.
- Completed lesson cannot be reopened for mutation.
- Home immediately reflects canonical completion.

**Tests/evidence:** Span tests, lifecycle transaction test, end-to-end complete lesson, Gate D partial review.

**P3-C verification.** Unit tests cover Unicode code point offsets, punctuation, repeated characters, prerequisites, and eligible sentence coverage. Disposable PostgreSQL verified pinned passages, authentication, rollback, canonical retries, lifecycle events, next-lesson queue priority, read-only completion, and Home's completed day. Chromium completed an ordinary lesson with the authored transit starting knowledge, toggled repeated characters by keyboard, verified 320 px layout and axe, retried a lost Finish response, and reopened the read-only summary. All 110 repository tests and 15 Chromium checks passed, along with typecheck, lint, and the Vercel smoke build. [In-context reading](docs/evidence/p3-c/context-reading.png) and [ordinary summary](docs/evidence/p3-c/ordinary-summary.png).

**Curriculum coverage.** The reviewed transit week assumes some starting knowledge. Some real bundles, including the fresh five-card transit bundle, have no compatible reviewed sentences. Reading presents an empty state and still allows ordinary completion after Lock-In. Broader reviewed sentence coverage is needed to offer in-context practice for those bundles.

**Stop gate:** Validate a complete ordinary 10–15 minute lesson with real fixture content.

The project owner authorized P3-D after the ordinary lesson fixture and P3-C verification were provided.

---

### S16 — Milestone achievement

**Outcome:** Completing the final required character for a prioritized milestone produces one restrained, practical achievement moment.

**Includes**

- Transactional milestone detection during lesson completion.
- Unique persisted user-milestone completion.
- Completion-summary Continue behavior when an achievement is pending.
- Practical ability explanation, real-world action prompt, restrained optional audio/confetti, and reduced-motion behavior.
- Final Return Home action.

**Excludes**

- Badges, points, recurring challenges, or separate achievement economy.
- Replaying achievement because of retries or page refresh.

**Acceptance criteria**

- Milestone triggers exactly once on the correct completion boundary.
- Reordering does not revoke completed milestones or alter past learning.
- Summary cannot accidentally bypass a newly triggered achievement.
- Reduced-motion/audio preferences are respected.
- No achievement appears on ordinary lessons.
- Gate D passes the full core learning loop.

**Tests/evidence:** Boundary/idempotency tests and ordinary-versus-achievement browser paths.

**P3-D verification.** The final transit milestone was recorded only on Saturday Finish in the six-day fixture. PostgreSQL also verified rollback, concurrent receipt replay, retained rank and lesson history after reordering, and the Finish boundary when the last required character was marked Already Know. Chromium verified that the summary requires Continue, an interrupted claim can be retried across refresh, an already presented achievement stays closed, and the reduced-motion view has no animation. The celebration sound requires an explicit action. All 112 repository tests and 16 Chromium checks passed, along with typecheck, lint, and the Vercel smoke build. [Milestone summary](docs/evidence/p3-d/milestone-summary.png) and [transit achievement](docs/evidence/p3-d/transit-achievement.png).

**Stop gate:** Gate D acceptance before scaling practice/report features.

---

### S17 — Today's Flashcards

**Replaced on 2026-12-26** by [This Week's Flashcards](#p4-c1-this-weeks-flashcards). This section records what P4-A accepted.

**Outcome:** Users can practice today's characters in quick, repeatable single-pass sessions without changing learned state automatically.

**Includes**

- Familiar reveal card and Missed/Got it controls.
- Each current-day character exactly once per pass.
- Try Again after the final card.
- Practice attempt submission for later difficulty evaluation.
- Safe exit at any time.

**Excludes**

- Three-pass behavior.
- Automatic demotion.
- Required session summary.

**Acceptance criteria**

- A pass contains no duplicates or omissions.
- Response does not alter lifecycle automatically.
- Try Again begins a fresh pass over the same eligible set.
- Today's deck remains available after lesson completion and handles pre-lesson/empty states explicitly.
- Exiting returns to Home without corrupting the pass or lesson.

**Tests/evidence:** Deck-order unit tests and start/exit/retry browser flow.

**Stop gate:** Confirm casual-session pacing and request count against capacity budget.

#### P4-A implementation contract

- **Scope.** Today's Flashcards from Home for a completed lesson. The difficulty prompt, attempt retention, and manual send back belong to P4-C. All Flashcards belongs to P4-B.
- **Deck.** Every character in today's completed lesson once, in lesson order, from the lesson's pinned release. This includes Already Know characters and characters marked unknown in reading. Try Again restarts the same deck without a request.
- **Unavailable states.** An unfinished or unopened lesson shows "Finish today's lesson first" and links to it. Sunday, an empty queue, and an unavailable curriculum each show a short explanation. P4-B adds the All Flashcards link.
- **API.** `practice.getTodayDeck` is read-only. `practice.recordPass` takes a UUIDv7 operation ID, the lesson ID, and one to all of the deck's characters with their results. It rejects unfinished lessons, other learners' lessons, duplicates, and characters outside the lesson. A pass finished after midnight is still accepted.
- **Persistence.** `practice_attempts` holds one immutable row per answered card. Recording never changes `user_characters` or `learning_events`.
- **Saving.** The client submits one batch when a pass ends or the learner leaves partway through. A failed save at the end of a pass can be retried with the same operation ID. Closing the browser mid-pass loses that pass. [ADR-019](docs/decisions/019-p4-practice-attempt-batches.md)

**P4-A verification (2026-12-26).** PostgreSQL 17.12 verified the deck before and after completion, on Sunday, and on the next day; the presence of an Already Know character and its replacement; authentication and ownership; rejected duplicates and outside characters; concurrent and conflicting retries; and unchanged learned state and events after recording. Reducer tests covered decks of one, five, and ten cards. In Chrome, a real lesson was completed and practiced by keyboard at 320 px with axe checks, a lost save reply, Try Again, and a partial exit. All 123 repository tests and 25 browser checks passed, along with typecheck, lint, format, and the Vercel smoke build. [Before the lesson](docs/evidence/p4-a/lesson-first.png), [card front](docs/evidence/p4-a/today-front.png), and [revealed card](docs/evidence/p4-a/today-revealed.png).

**Request count.** Opening the deck and completing two passes uses three practice requests at any bundle size, against a daily budget of 23. Each further pass adds one.

**Owner review (2026-12-26).** The project owner accepted P4-A on functionality and deferred visual tweaks until an MVP is available. P4-B has not begun.

**Open items.** Native screen-reader verification is not done. Practice rows have no 35-day cleanup until P4-C, so shared rollout should wait for it.

---

### S18 — All Flashcards practice and character library

**Outcome:** Users can practice endless non-repeating learned-character cycles and browse a useful learned-character reference library.

**Includes**

- Randomized full-library cycles with no repeats until exhaustion, then reshuffle.
- Exit directly to library.
- Paginated/filterable library by milestone, HSK level, pronunciation, and recently learned.
- Character, pronunciation, manual audio, and Chinese/pronunciation-only compound examples.
- Manual Send back to To-Learn entry point, with confirmation.

**Excludes**

- English translations on library compounds.
- Global search beyond required filters unless trivial.
- Offline deck sync.

**Acceptance criteria**

- Every eligible learned character appears once before any repeat.
- Cycle behavior remains valid across empty, one-card, and changing-library cases.
- Filters compose predictably and pagination does not duplicate rows.
- Selecting a library character deliberately plays the correct audio.
- Manual re-queue is authorized, idempotent, and immediately reflected.
- Practice can be any length without a mandatory summary.

**Tests/evidence:** Shuffle property tests, pagination/filter integration tests, library/practice browser flows.

**Stop gate:** Review query/index behavior with a realistically sized learned library.

#### P4-B implementation contract

- **Scope.** All Flashcards practice, the learned-character library, and manual send back from both. The difficulty prompt belongs to P4-C.
- **Practice.** `practice.getAllDeck` returns every learned character once. The client shuffles it, shows each card once, then reshuffles without repeating the last card. Each session starts a new shuffle. P4-C replaced Missed and Got it with Next character, by project owner decision on 2026-12-26 ([ADR-019](docs/decisions/019-p4-practice-attempt-batches.md)).
- **Library.** `library.listCharacters` returns pages of 50 with a key-based cursor. Milestone, HSK level, and pronunciation filters combine. Pronunciation matches the start of the Pinyin or Zhuyin reading and ignores tones. Sort by recently learned, HSK level, or pronunciation. Selecting a character plays its audio. Compounds show Chinese and pronunciation only, up to three.
- **Content.** Characters come from the active release. A character dropped from it is still shown from the release it was learned in.
- **Send back.** `library.sendBackToLearn` takes a UUIDv7 operation ID, requires a confirmation in the client, moves a learned character to the front of the queue, and records one `character_requeues` row. A character that is no longer learned returns a conflict.
- **Scale check.** Tests generate a 1,500-character library. It is never written to the curriculum folder.

**P4-B verification (2026-12-26).** On PostgreSQL 17.12, a generated 1,500-character library was paged in all three orders without repeated or skipped rows, including when characters were sent back between pages. Tests also covered combined filters, tone-free Pinyin and Zhuyin matching, authentication and ownership, concurrent and conflicting send backs, an empty library, and a character dropped from a newer release. Shuffle tests covered decks of 1 to 300 cards over three cycles, removal, and one-card decks. In Chrome, a 62-character library was filtered, played, practiced through a full cycle by keyboard at 320 px with axe checks, and used for a lost send-back reply. All 141 repository tests and 26 browser checks passed, along with typecheck, lint, format, and the Vercel smoke build. [Library](docs/evidence/p4-b/library.png).

**Scale review.** The first version of the learned-history query rescanned all history for each character when table statistics were missing (548 ms at 1,500 characters). Two separate lookups replaced it, and a test keeps the average page below 100 ms on tables without statistics. The full 1,500-card deck is about 180 KB before compression and needs one request per session.

**Owner review (2026-12-26).** The project owner accepted P4-B. P4-C has not begun.

**Open items.** Native screen-reader verification is not done. Shared rollout needs migrations 0017 and 0018.

---

### S19 — Rolling difficulty detection and controlled correction

**Outcome:** The third miss within the latest five observed practice appearances triggers an immediate choice without automatic demotion.

**Includes**

- Server-authoritative rolling-window logic for This Week's Flashcards only. All Flashcards has a manual send back and no scored answers.
- Immediate popup on the third miss, including three consecutive misses before five total observations.
- Send back or Keep Practicing decision.
- Window reset after either decision.
- Bounded detailed-attempt retention.

**Excludes**

- Triggering from Lock-In Review.
- Automatic re-queue.
- Permanent storage of every practice answer.

**Acceptance criteria**

- All miss/hit sequences of length up to five produce the specified outcome.
- Exactly one unresolved prompt exists per character/window.
- Retry/concurrent devices cannot trigger duplicate decisions or re-queues.
- Keep Practicing resets observation without changing learned state.
- Send back transitions once and resets observation.
- Attempt cleanup does not break active windows or weekly counts.

**Tests/evidence:** Table/property tests for sequences, concurrency integration test, both popup decisions end-to-end.

**Stop gate:** Verify practice request/storage budgets with representative traffic.

#### P4-C implementation contract

- **Scope.** The prompt exists only in Today's Flashcards, now This Week's Flashcards. All Flashcards offers Next character and a manual send back (project owner, 2026-12-26).
- **Window.** The deck supplies each character's results since the lesson finished or since its last decision. The client asks on the third miss in the last five. Characters already back in To-Learn are not asked about.
- **Decision.** `practice.recordPass` accepts at most one decision, attached to a miss, and saves it immediately with the answers so far. The learner stays on the prompt until it is saved. The server records it only if the window still holds three misses, so a second device cannot decide twice. Send back moves only a learned character.
- **Leaving.** Leaving without choosing saves the miss. The prompt returns on a later miss while the window still holds three.
- **Retention.** Practice detail lasts until the learner's week ends on Sunday night (project owner, 2026-12-28; it was 35 days before). Each saved pass deletes that learner's attempts and decisions from before the pass's week. A database policy prevents the runtime from deleting rows from the current week.

**P4-C verification (2026-12-26).** Tests covered every sequence of up to seven results, both choices, a reset count, prompt retry after a failed save, stale and concurrent decisions, a single re-queue, and expiry at 34 and 36 days for the learner only. In Chrome, misses from separate visits led to the prompt, which was answered by keyboard at 320 px with axe checks. All 146 repository tests and 26 browser checks passed, along with typecheck, lint, format, and the Vercel smoke build. [Prompt](docs/evidence/p4-c/difficulty-prompt.png).

**Budget review.** A decision adds one request. A practice row takes about 274 bytes with indexes. Two ten-card passes a day for 35 days is about 190 KB per learner, or 190 MB of the 500 MB allowance at 1,000 daily learners.

**Open items.** Native screen-reader verification is not done. Shared rollout needs migrations 0017 to 0019. Practice rows of a learner who stops practicing remain until they practice again or delete their account.

**Owner review (2026-12-26).** The project owner accepted P4-C and asked for the weekly deck below before P4-D.

#### P4-C1 This Week's Flashcards

- **Scope.** This Week's Flashcards replaces Today's Flashcards on Home. All Flashcards is unchanged.
- **Deck.** `practice.getWeekDeck` returns each character from lessons completed since Monday in the learner's timezone, once, including Already Know characters and those marked unknown in reading. A relearned character uses its latest lesson's release and starts a new count. A character assigned in an unfinished lesson is left out. A character that is no longer learned stays, without the prompt.
- **Availability.** Earlier characters stay open before today's lesson is finished. "Finish today's lesson first" appears only when the week has no characters yet and a lesson is available. Sunday shows the whole week. An empty week links to All Flashcards.
- **Passes.** The client shuffles every pass and does not open with the card that ended the last one.
- **Saving.** `practice.recordPass` takes the deck's Monday instead of a lesson ID and checks characters against that week, so a pass can be saved after midnight. The client saves every ten answers, at the end of a pass, on exit, and after a decision. [ADR-019](docs/decisions/019-p4-practice-attempt-batches.md)
- **Persistence.** No migration. `practice_attempts.mode` stays `today`, which is its only value.

**P4-C1 verification (2026-12-26).** On PostgreSQL 17, tests covered week boundaries in three time zones and across both DST changes, two releases in one week, a relearned character, access before today's lesson, Sunday, an empty week, misses across days, a save after the week ended, retries, and other learners' data. Component tests covered saves every ten answers, shuffling, and an earlier failed save during the prompt. In Chrome, the deck and prompt were used by keyboard at 320 px with axe checks. All 154 repository tests and 26 browser checks passed, along with typecheck, lint, format, and the Vercel smoke build.

**Budget review.** At ten characters a day, a full week is 60 cards and six saves per pass. Two such passes use 13 of the 23 daily requests. Two full passes every day for 35 days store about 740 KB per learner at ten characters a day, or 370 KB at five. At 1,000 daily learners that is 740 MB or 370 MB of the 500 MB allowance.

**Open items.** Storage at ten characters a day would exceed the allowance near 1,000 daily learners, so retention needs review before then. Native screen-reader verification is not done. Shared rollout still needs migrations 0017 to 0019.

**Owner review (2026-12-26).** The project owner accepted P4-C1 together with P4-D.

---

### S20 — Sunday review and weekly performance report

**Outcome:** Sunday replaces the daily lesson with one unscored review of the week's learned characters and saves a historically stable report.

**Includes**

- Sunday local-date routing and no-new-character enforcement.
- Each character learned that local week once as an ordinary reveal card.
- Manual Send back to To-Learn only; no Missed/Got it or multi-pass requirement.
- Empty-week state directing to All Flashcards.
- Snapshot report for days practiced, new learned, reviewed, sent back, and milestone progress.
- Report schema version.

**Excludes**

- Retrospectively changing saved reports.
- Normal Monday–Saturday lessons on Sunday.

**Acceptance criteria**

- Week boundaries are correct across timezone/DST fixtures.
- Review eligibility is stable and duplicate-free.
- No new assignment occurs on Sunday.
- Completing review saves one report atomically and idempotently.
- Later re-queue or curriculum changes do not alter the saved report.
- Empty Sunday creates no misleading performance counts.

**Tests/evidence:** Week-boundary/report snapshot tests and empty/non-empty Sunday browser flows.

**Stop gate:** Product review of report usefulness and non-gamified tone.

#### P4-D implementation contract

- **Scope.** The Sunday review and its report. Browsing past reports belongs to P4-E. This Week's Flashcards stays separate and repeatable on Sunday.
- **Review list.** `weekly.openReview` works only on Sunday in the learner's timezone. The first open fixes the list in `weekly_reviews`: each character learned that week, once, that is still learned. Characters marked Already Know are included even if that lesson was never finished. A relearned character uses its latest lesson's release. A character sent back after the list is fixed stays on it, marked as sent back.
- **Finishing.** `weekly.completeReview` takes a UUIDv7 operation ID, the week's Monday, and the characters to send back. The send backs and the report commit together. If another device has already saved the report, that report is returned and the new choices are not applied. The screen says so.
- **After midnight.** A review opened on Sunday can be saved until Monday ends, for the week it started in. A review that was not opened on Sunday has no catch-up.
- **No cards.** If nothing was learned, the page links to All Flashcards and saves nothing. If everything learned was already sent back, the page says so and still offers the report.
- **Report counts** (project owner, 2026-12-26):
  - Days practiced: local dates with a completed lesson or saved This Week's Flashcards answers. The Sunday review and All Flashcards do not count.
  - New characters learned: distinct characters learned or marked Already Know that week, including any sent back since.
  - Characters reviewed: distinct characters in that week's completed warmups and the Sunday review. Monday's warmup can include the previous week's characters.
  - Characters sent back: distinct characters that were learned and then returned to To-Learn, from any source. New characters marked unknown in reading do not count.
  - Milestone progress: milestones reached that week, characters left to the next one, and characters learned out of the target.
- **Persistence.** Migration 0020 adds `weekly_reviews` and `weekly_reports`, adds the character to the `character_requeues` key, and allows the `sunday` source. A report stores finished counts, milestone text, and schema version 1. The runtime has no permission to change or delete it. The review list is deleted once its report is saved.

**P4-D verification (2026-12-26).** On PostgreSQL 17, tests covered local week boundaries in three time zones and across both DST changes, a stable list on two devices, Already Know, sent-back, and relearned characters, two releases in one week, every report count, retries and competing devices, rollback, saves before and after Monday's end, an unchanged report after a later send back and a release switch, an empty week, a week that was all sent back, and other learners' access. In Chrome, a full and an empty Sunday were completed by keyboard at 320 px with axe checks, including a lost save reply and reopening the report. The browser fixture sets its own Sunday, so it does not depend on the day it runs. All 170 repository tests and 28 browser checks passed, along with typecheck, lint, format, and the Vercel smoke build. [Review card](docs/evidence/p4-d/sunday-card.png), [report](docs/evidence/p4-d/weekly-report.png), and [empty Sunday](docs/evidence/p4-d/sunday-empty.png).

**Budget review.** A Sunday review takes two requests, plus one to reopen the report. A report stores about 470 bytes before indexes, once a week.

**Owner review (2026-12-26).** The project owner accepted P4-D.

**Open items.** Native screen-reader verification is not done. Shared rollout needs migrations 0017 to 0020.

---

### S21 — Activity history and settings

**Outcome:** Users can inspect historical activity/reports and safely modify only preferences permitted after learning starts.

**Includes**

- Expandable activity-only calendar across prior weeks/months.
- Total days learned.
- Past Sunday access to saved reports.
- Daily bundle size changes affecting future unassigned lessons only.
- Milestone reordering affecting future queue selection only.
- Timezone setting according to the accepted policy.

**Excludes**

- Character-level history by date.
- Placement retake, track switch, or mutation of assigned/completed lessons.
- Pronunciation-display changes, by project owner decision for P4-E.
- Dark mode.

**Acceptance criteria**

- Calendar status matches canonical lesson/report history.
- Saved reports open from the correct Sunday.
- Bundle-size change does not modify today's assigned lesson.
- Reordering does not change learned state or past assignments.
- Locked fields reject direct API mutation.
- Timezone changes cannot create two lessons for one real intended learning day under the accepted policy.

**Tests/evidence:** Settings invariants, calendar queries, timezone-change tests, responsive history/settings flow.

**Stop gate:** Review all post-onboarding mutability rules against product spec.

**Implementation:** Home opens the activity calendar and saved Sunday reports. Settings saves lesson size, milestone order, and a scheduled time zone change. Migration 0021 stores timezone transitions and pins the milestone order used for replacements in open lessons. [P4-E implementation contract](docs/contracts/p4-e-contract.md)

**Local verification (2026-12-26).** PostgreSQL 17.12 covered history across months, report ownership, pinned lesson priorities, save retries, westward and date-line timezone changes, both DST transitions, and in-flight Sunday review and flashcard saves. Chrome exercised the calendar, report, and Settings by keyboard at 320 px with axe checks and a lost save reply. All 177 repository tests and 12 Chrome checks passed, along with lint, typecheck, format, and the Vercel smoke build.

**Owner review (2026-12-26).** The project owner tested the local preview and reported that all checks passed. P4-E and P4 are complete.

**Shared database (2026-12-26).** The operator confirmed that Supabase applied migrations 0007–0021 after the migration runner was corrected to execute 0007 as the app owner. The application deployment is pending.

**Open items.** Native screen-reader verification remains an item for release readiness.

---

### S22 — Production readiness and release candidate

**Outcome:** The integrated MVP is safe and understandable to release within the stated free-tier envelope.

**Includes**

- Full accessibility and responsive review.
- Security headers, rate limits, input bounds, authorization audit, webhook verification, secret review, and dependency audit.
- Sentry/PostHog integration with explicit events, sampling/caps, and no sensitive autocapture.
- Account export/deletion flow and documented privacy/age/region policy.
- Database backup/restore exercise and migration runbook.
- Retention/compaction job verification.
- Realistic load/capacity test and quota dashboard/checklist.
- Browser/device matrix and full-story Playwright suite.
- Content/audio approval report for the launch slice.
- Operational runbook for provider outage/quota exhaustion.

**Excludes**

- Native mobile app, offline sync, notifications/widgets, Japanese, handwriting, dark mode, and gamification.
- Claiming an SLA from free-tier services.

**Acceptance criteria**

- Complete account → onboarding → Monday lesson → practice → Sunday report story passes.
- Cross-user authorization tests show no data leakage.
- Retry/double-submit tests preserve lifecycle invariants.
- Critical screens pass keyboard and automated accessibility checks; manual screen-reader smoke test is documented.
- Restore test recovers a known snapshot.
- Account deletion removes/anonymizes all documented user data targets.
- Load results fit below agreed warning thresholds or produce a paid/migration decision.
- Launch content has no missing/unapproved audio or broken references.
- No critical/high defects remain and all prior gates are recorded as accepted.

**Evidence:** Release checklist, test reports, capacity report, restore record, content report, and Gate E sign-off.

**Stop gate:** Release is a deliberate user decision; completing S22 does not authorize deployment or public launch by itself.

#### P5 contract pass

**Starting state (2026-12-26).** The working branch is `p4/practice` at `d69a68a` with local scenario-picker work present. GitHub confirms [PR #17](https://github.com/ce13ry/unwash/pull/17) merged as `d5c332f` on `main`. The commit has a [successful Vercel deployment](https://vercel.com/calebzs-projects/unwash/5HJKCuZh9ov4qeRamW5TuCRrNHAU) and public `/api/health` returned 200. The owner confirmed shared Supabase through `0021` and the reviewed Simplified Mandarin pilot active. Protected live verification remains open.

| S22 acceptance criterion | Existing evidence | Remaining work and owner decision |
| --- | --- | --- |
| Account through Sunday report | Gates C and D, P4-D/E coverage and the connected P5 browser story below | Verify the selected launch curriculum provides in-context reading for a fresh learner. Confirm hosted Clerk email and Google sign-in on the authorized release candidate. |
| Cross-user authorization | S02 runtime grants, P4 coverage and the P5 procedure review and two-account API regression below | Verify the new headers, protected sign-in and webhook delivery behind the authorized hosted configuration. Owner approves enabling the webhook firewall rule. |
| Retries preserve lifecycle | [Operation receipts](docs/decisions/011-s02-operation-idempotency.md), Gate D, P4 retries and P5 practice rate-limit concurrency coverage | Retain the existing lifecycle regression suite for the candidate. |
| Keyboard, automated accessibility and native screen reader | [S03 browser evidence](docs/evidence/s03/verification.md), P1–P4 coverage and P5 keyboard, axe and reflow checks at both widths | Complete native spoken screen-reader and real-device checks for the integrated flow. |
| Restore known snapshot | [S02 test report](docs/evidence/s02/test-report.md), [checkpoint 4](#p5-checkpoint-4-evidence) and the [database runbook](docs/runbooks/s02-database.md) | Verify the authorized shared-project archive. Owner confirms the recurring cadence, encrypted recovery location and recovery targets. |
| Deletion covers all targets | [Clerk lifecycle ADR](docs/decisions/010-s02-clerk-user-lifecycle.md), migration 0022 and the checkpoint 3 local synthetic account coverage below | Verify hosted Clerk deletion and signed retry, reconcile existing tombstones, and prove deletion reconciliation in the restore checkpoint. Owner still approves the public privacy, age and region policy. |
| Load within warning thresholds | [Checkpoint 5 capacity report](docs/evidence/p5-capacity.md) and the [technical capacity plan](specs.md#15-free-tier-capacity-plan) | Owner confirms the early-access cap or approves a capacity change and decides how to address the 25-request peak at ten characters. Verify hosted transfer, CPU, storage growth and cleanup cadence before expansion. |
| Approved launch content and intact references | [S04 approval and media evidence](docs/evidence/s04/verification.md), [curriculum runbook](docs/runbooks/s04-curriculum.md) | Revalidate the exact launch slice, fresh-bundle sentence coverage, supporting compounds and delivered audio. Owner decides Simplified pilot versus wider/Traditional availability and confirms repository authoring or CMS need. |
| Prior gates accepted and no critical/high defects | Gates A–D and P4 acceptance above | Consolidate defects and operational evidence, verify closure and obtain separate Gate E, deployment and public launch decisions. |

Execute one checkpoint at a time.

1. Full-story and accessibility baseline. Run the launch slice on an isolated PostgreSQL 17 database with the existing Clerk browser fixture, an injected Monday-to-Sunday learning clock and real tRPC calls. Verify sign-in, setup, each Monday lesson stage, a weekly pass, Sunday, reopening the stored report and saving a permitted setting. Check focus, keyboard, axe and reflow, record native and device checks, and fix reproducible flow, accessibility and integrity defects. Defer cosmetic findings.
2. Defensive security and privacy. Complete the authorization and retry matrix, audit production defaults and document policy decisions.
3. Account export and deletion. Verify both flows using synthetic identities and the approved target inventory.
4. Backup and restore. Recover and verify a current-schema snapshot on a fresh isolated database.
5. Retention and capacity. Prove cleanup and compaction, measure realistic load against the agreed limits and record quota response ownership.
6. Observability. Verify health, sanitized request IDs, Sentry source maps and sampling, explicit PostHog events with autocapture disabled, caps, alerts and outage/quota recovery. Owner approves provider configuration, collection limits and alert ownership.
7. Launch content and release evidence. Verify the approved scope, known content gaps and browser/device matrix. Bring the consolidated checklist to the owner for Gate E.

**Checkpoint 1 readiness.** P4 acceptance covers S16–S21. The story follows [product flows A–D](features.md#2-core-features--flows), the [test strategy](specs.md#14-testing-strategy) and the [settings contract](docs/contracts/p4-e-contract.md). It uses existing schema and API entry points. Acceptance requires a completed Monday lesson, the same learner's saved weekly pass and immutable Sunday report after reload, persisted lesson size, and a recorded keyboard/axe/reflow matrix with remaining manual checks. The owner’s later release and policy decisions do not alter this local pilot walkthrough.

#### P5 checkpoint 1 evidence

- **Connected story.** [Playwright](apps/web/browser/full-story.e2e.mjs) takes a fresh fixture identity through sign-in, Simplified Mandarin onboarding, Monday Warmup → Learn → Review → Read, Wednesday flashcards and Sunday review. The stored report shows two days practiced, five characters learned and reviewed, and zero sent back. The learner reopens the same report from the activity calendar the next Monday and saves a 10-character lesson size that survives reload. The browser uses real API calls and disposable PostgreSQL 17.12. The server fixture advances the learning clock while operation receipts use real time.
- **Accessibility baseline.** Windows Chrome 159 passed at 320 × 800 and 1440 × 900. Axe and horizontal reflow checks covered sign-in, track choice, diagnosis, ranking, Home, warmup, teaching, revealed lesson cards, reading, weekly flashcards, Sunday review, the report, history and settings. Keyboard checks covered visible focus on Continue, radio selection, reveal, focus after card advance, report focus and return focus to history and settings. The 320px reading and library captures also passed visual inspection. The lesson step labels wrap to a second line at that width. Review that layout in the later cosmetic pass.
- **Curriculum gap.** Both fresh accounts reached the Read fallback because the reviewed pilot has no compatible sentences for that bundle. The separate reviewed-sentence regression passed with prerequisite characters already learned. The full lesson content criterion stays open until the owner approves a compatible launch release.
- **Manual checks.** This environment could not verify native screen-reader speech. Run the integrated smoke test with Narrator or NVDA and VoiceOver on an authorized release candidate. Listen for focus and question progress, Mandarin language switching, audio and reveal controls, report values and the settings save announcement. Check 200% zoom, forced colors, touch and font fallback on representative macOS, iOS and Android devices. Verify both hosted Clerk sign-in methods.
- **Regression evidence.** All 15 Playwright tests in the P3/P4 fixture suite passed, including the scenario picker and both P5 viewports. All 178 repository tests passed with PostgreSQL enabled. Changed-code formatting, lint, typecheck and the local Vercel build smoke test passed. The local scenario picker work was preserved.

#### P5 checkpoint 2 evidence

| Procedure family | Authorization and retry evidence |
| --- | --- |
| Account and onboarding | The verified Clerk subject resolves the local account. Preference, diagnosis and plan writes use strict inputs, account locking, revisions and operation receipts. Existing account, placement and plan tests cover duplicate delivery, stale setup, and atomic confirmation. |
| Home and lesson | Dashboard and history are account-scoped. Lesson ID lookups match the session owner before reading items or writing milestones and progress. Existing assignment and checkpoint tests cover concurrent opens, rewinds, replacement, context completion and achievement claims. |
| Library and practice | Decks and library reads derive membership from the current account. Requeue and practice writes validate membership, serialize on that account and use operation receipts. The new two-account regression rejects a foreign practice card and library mutation. A concurrent practice test verifies the 60-write minute boundary, a successful replay at the limit and an independent budget for another account. |
| Weekly review and settings | Report lookup, open review and finalization use the session account and week. Settings only accepts permitted values for that account. Existing tests cover duplicate review completion, time zone cutover and lost settings responses. The new HTTP regression verifies a second account cannot read the first account's lesson or report, and sees its own settings and deck. |

- **Local safeguards.** Clerk session requests require a bearer token and HTTPS authorized parties outside local development. All API responses use `no-store`. A 1 MiB cap applies before parsing write bodies, alongside procedure-specific input bounds. Diagnosis retains its 30-write minute budget. Practice accepts up to 60 fresh batches per account per minute. Matching operation receipts remain replayable at the limit. The build emits CSP, clickjacking protection, content-type, referrer and browser-permissions headers. The policy allows the configured Clerk frontend and supported challenge resources, with pronunciation media restricted to the R2 domain.
- **Privacy and dependencies.** The Clerk SDK telemetry collectors are disabled. API logs carry request IDs, error codes and known procedure names. Unknown paths, request bodies and secrets stay out of the application logs. A tracked-file credential pattern scan matched only a synthetic Supabase URL in a test. The dependency audit found a development-only transitive esbuild advisory under Drizzle Kit. The override selects the patched version already used elsewhere in the workspace.
- **Verification.** All 183 repository tests passed on disposable PostgreSQL 17.12, including signed webhook, stale-account, concurrent practice budget and two-account cases. All 15 Playwright regressions passed. Changed-file formatting, lint, typecheck and the local Vercel preview build smoke test passed. The post-fix audit reported zero published advisories across the lockfile, and the generated static bundle had no credential-pattern matches.
- **Owner decisions.** Confirm the minimum age, intended learner regions, provider and backup residency constraints, and public privacy wording. The checkpoint 3 contract records the later owner decisions on deletion order, the terminal marker, and backup expiry. Checkpoint 6 owns any app telemetry collection and retention limits. Treat the database region as infrastructure evidence when writing the launch policy.
- **Hosted checks.** Verify Clerk email code and Google sign-in, CSP and headers, and a signed webhook delivery in an authorized hosted environment. The route-specific webhook throttle is specified in the [Vercel runbook](docs/runbooks/s01b-vercel.md#release-security-checks). Publishing the firewall rule requires the release owner's authorization.

#### P5 checkpoint 3 contract

- **Export.** A signed-in learner can download a private versioned JSON file during onboarding or from Settings. The file contains Unwash-owned profile and draft data, diagnosis, preferences and plans, progress and lesson history, practice, and open or saved weekly review data. The file omits the Clerk identity record, operation receipts and internal revision metadata. The authenticated endpoint uses a read-only snapshot and streams rows in bounded pages. [Vercel streaming limits](https://vercel.com/docs/functions/limitations#response-body-size).
- **Owner-approved deletion.** Block Unwash access when the learner confirms then purge after Clerk confirms removal, through the Backend API or a signed deletion webhook. On failure the account stays blocked and a still-signed-in learner can retry after refresh. Keep the terminal marker under ADR-010 to prevent delayed events from reprovisioning the account. Use the existing seven-daily and four-weekly encrypted backup rotation and reapply deletions before a restored database serves learner traffic. [Clerk deletion events](https://clerk.com/docs/guides/development/webhooks/syncing), [restoration procedure](docs/runbooks/s02-database.md#account-erasure-and-restored-backups).
- **Data targets.** Clerk owns login identity and sessions. Confirmed deletion cascades all user-associated PostgreSQL rows, including draft setup, diagnosis, plan and priorities, time zone changes, lesson details, practice and requeues, weekly state and retained retry receipts. The marker keeps the Clerk reference and deletion time plus mandatory technical row fields. Public R2 contains shared curriculum assets. The app currently has no learner uploads or Sentry/PostHog learner profile to erase. The observability checkpoint must verify deletion for any learner-linked records it introduces.
- **Deployment prerequisites.** Apply migration `0022` before deploying this code. Use an authorized hosted test account to verify Clerk deletion and the signed webhook, reconcile previously blocked accounts, and confirm the procedure on a disposable restore. Public privacy wording, minimum learner age and supported regions remain owner decisions.

**Checkpoint 3 verification.** The disposable PostgreSQL test exported 129 practice rows across cursor pages, included the saved weekly report and denied access to other accounts. It verified that a provider failure leaves learning data intact while access is blocked, provider confirmation removes every targeted learner table row, and a repeated deletion or delayed Clerk update preserves the terminal marker. Another test checked the Clerk SDK response contract with synthetic responses. The 320px [browser regression](apps/web/browser/account-data.e2e.mjs) downloaded the JSON file, checked keyboard focus, reflow and axe, and retried an interrupted deletion after reload. All 16 learner Playwright tests passed. The full repository check passed with 185 tests and the local Vercel build smoke test. The scenario picker continues to use isolated synthetic identities.

#### P5 checkpoint 4 evidence

- **Archive and recovery.** The repeatable [rehearsal](apps/api/test/backup-restore.rehearsal.ts) used two isolated PostgreSQL 17.12 clusters. It dumped the synthetic `unwash` schema through migration `0022`, encrypted the custom archive with Windows current-user DPAPI, and restored the decrypted bytes in one transaction. The archive was 110,865 bytes and the encrypted copy was 111,094 bytes. The dump took 299 ms, restore took 424 ms, and the first deletion replay took 33 ms. These timings describe the small synthetic snapshot.
- **Verification.** The restore preserved counts and ownership across 23 tables, 129 validated constraints, 62 RLS policies, effective table, column and routine grants, and the full 23-entry migration ledger. The migration runner found zero pending files. The restricted API recovered learned progress and the exact saved weekly report, denied deletion of report rows, and passed its read-only diagnostic.
- **Deletion reconciliation.** Replaying the authoritative markers twice preserved their times and status. Two confirmed deletions removed restored learner data or reinstated a marker for an identity created after the backup. Two pending account blocks remained in force. Sign-in and export were rejected for all four marked subjects.
- **Runbook correction.** The schema-filtered archive preserved existing routine grants and omitted the database-wide default for future routines. The [restore instructions](docs/runbooks/s02-database.md#rehearse-the-current-schema) now explicitly reapply that default and verify it before later migrations.
- **Repository checks.** `pnpm check` passed with 185 tests and the local Vercel build smoke test.
- **Owner decisions.** Confirm the recurring backup schedule, encrypted recovery location, and acceptable data loss and recovery time before the shared recovery exercise. The seven-daily and four-weekly rotation remains approved.

#### P5 checkpoint 5 evidence

- Migration `0023` adds expiry indexes for practice attempts and decisions and a partial index for operational events. The bounded operator pass preserves recent practice, live receipts, durable learning state and weekly snapshots. Tests verify cleanup across inactive accounts, 1,000-row batches, locked-row skips, reruns, and preservation of unsnapshotted and cross-week events. [Maintenance runbook](docs/runbooks/s02-database.md#retention-maintenance).
- The local rehearsal exercised 36 learners, up to 12 concurrently, along with 72,900 practice records. It cleared a synthetic 2,160-attempt expiry backlog in three batches. A full Saturday at pace ten took 25 requests against the 23-request target. The mixed-pace 1,000-daily-learner projection needs about 529 MB for practice alone, exceeding the 500 MB database quota. [Capacity evidence and quota checklist](docs/evidence/p5-capacity.md).
- The normal operator preview and apply commands passed on a fresh disposable database. `pnpm check` passed with 186 tests and the local Vercel build smoke test.
- The project owner is accountable for the recurring cleanup and quota review. Confirm the assigned operator and daily cadence before live maintenance. Owner decisions remain open on the learner cap, the peak request target, and any change to storage design or hosting. Migration `0023` and all shared operations require authorized rollout.

#### P5 checkpoint 6 evidence

- The public application health route and an opt-in private database probe distinguish application configuration from database connectivity. API failures use a server-generated request ID, known area, status and duration. Local tests exercise authorized and rejected probes, sanitized database failures and a vendor quota response.
- Sentry error reports use allowlisted bundle positions and sampled, bounded delivery. The Vercel build stages matching browser and API source maps privately. Browser reporting is opt-in at both the API and web build. Preview symbolication and hosted delivery remain to be verified.
- PostHog collection uses explicit onboarding, lesson and weekly-review completion events after the first commit. The transport has no learner identifier, person profiles, GeoIP, browser SDK or autocapture. Tests cover bounded payloads, per-instance caps, independent event identifiers and suppression on operation replay or rollback.
- The private probe passed against disposable PostgreSQL. `pnpm check` passed with 190 tests and the local Vercel build smoke test. The build verified matching private source maps and no `.map` files in the deployable tree. All 16 learner Playwright tests passed. The Windows sandbox left the browser fixture API running after the assertions, and closing that test process allowed Playwright to exit successfully.
- The [observability runbook](docs/runbooks/s22-observability.md) records activation, data fields, caps, alert thresholds and provider outage and quota handling. The owner approves telemetry providers and region, retention and project-wide limits, browser endpoint rate limiting and the named alert recipient. The authorized preview must confirm ingestion, source map matching, alert delivery and the approved limits. Request timings are available through host metrics and failure logs. Sentry performance traces remain off pending a collection decision.

#### P5 checkpoint 7 evidence

- **Scope.** On 2026-12-26 the owner approved a Simplified-only launch with at most 250 daily learners. The server already withholds Traditional outside local development. The learner limit is an operating rule without enforcement in the app.
- **Content.** The launch slice matches its S04 approval hashes, and all 65 live audio clips match their approved bytes. New learners get no reading sentences for their first one to six lessons, depending on placement and pace, and ranges starting at HSK 2 or 3 never get one. The longest path is 13 lessons. A [second draft release](docs/evidence/transit-v2-review.md) closes the sentence gap in simulation. The owner approved it, and it was published on 2026-12-27 before the HSK 1–6 release replaced it. The reading selector now counts characters below the starting level as known.
- **Traditional.** On 2026-12-28 the owner asked for the same course in Traditional characters. A [converted HSK 1–6 release](docs/evidence/traditional-hsk-1-6-v3-review.md) is built and approved but not published. The server now offers a track once a release for it is live. The 250-learner limit covers both tracks.
- **Regression evidence.** All 190 repository tests, the build smoke test and 13 onboarding and curriculum browser tests passed. The 16 learner browser tests passed in both Chrome and Edge.
- **Checklist.** The [release checklist](docs/evidence/p5-release-checklist.md) records the content gaps, browser and device matrix, hosted checks and owner decisions.

- **HSK 1–6.** The [HSK 1–6 release](docs/evidence/hsk-1-6-v1-review.md) passed the agent's review and has been live on the hosted site since 2026-12-27. Most of its recordings have not been listened to, and the owner decided they need no human review. The [second version](docs/evidence/hsk-1-6-v2-review.md) ends every milestone with a reading passage and went live the same day. The [third version](docs/evidence/hsk-1-6-v3-review.md), also live since that day, gives each milestone more characters. Lessons now mix in core characters that no ranked milestone needs. Home links to finished milestones so learners can reread them.

- **Installable app.** The website now has a manifest, icons, safe-area spacing and install help in Settings. It has no offline support. The build checks the manifest and icons, and Chrome 159 on Windows reports the built app as installable. The [phone checklist](docs/runbooks/installable-app.md) has not been run on a real phone.

- **Daily reminder.** The owner asked for push notifications on 2026-12-27 and approved the [low-pressure policy](docs/superpowers/specs/2026-12-27-daily-reminder-design.md). Home offers one optional reminder a day, at 5:00 PM unless the learner changes it. Nothing is sent once the lesson or Sunday review is finished. It is built and tested locally. It needs the [rollout steps](docs/runbooks/s01b-vercel.md#turn-on-daily-reminders) and phone checks before it is finished.

- **Lessons every day.** On 2026-12-27 the owner removed the Sunday review and its weekly report. Every day now has a lesson. Sections of this archive that describe Sunday review record the earlier behavior. Saved reports stay in the database and in account exports.

Checkpoint 7 stays open until the hosted and manual checks are recorded. The approved content is published, and account deletion through the signed Clerk webhook works on the live site. Gate E, production changes and public launch remain separate decisions.

## 7. Product-story traceability

| Product story | Primary sprint(s) | Verification point |
| --- | --- | --- |
| US-01 — Guided diagnosis without requiring HSK knowledge | S07 | “I don't know,” practical questions, edge sentences, and deterministic recommendation pass end-to-end |
| US-02 — Reorder eligible milestones without undoing progress | S08, S21 | Initial complete ranking and later future-only reorder invariants pass |
| US-03 — Choose 5–10 daily characters | S08, S21 | Range validation and future-unassigned-lesson behavior pass |
| US-04 — Review previous two learning days | S12 | Eligibility, one appearance, empty state, and manual re-queue pass |
| US-05 — Connect characters to familiar pronunciation/compounds | S04, S13 | Reviewed audio and teaching-card content pass human/content validation |
| US-06 — Skip a known character without losing a daily slot | S13 | Atomic learn/review scheduling/replacement behavior passes retry tests |
| US-07 — Prove recognition and read in context | S14, S15 | Pass-three reducer and contextual lifecycle transaction pass |
| US-08 — One scheduled lesson per local day | S10, S11 | Server date, unique constraint, completion lock, and countdown pass |
| US-09 — Quick downtime flashcard practice | S17, S18 | Single-pass and arbitrary-length practice flows pass usability review |
| US-10 — Surface repeated difficulty without automatic demotion | S19 | All rolling-window sequences and both user decisions pass |
| US-11 — Sunday consolidation and saved summaries | S20, S21 | Sunday replacement, immutable report, and historical access pass |
| US-12 — Practical milestone achievement | S16 | Exact-once trigger and real-world action moment pass |

Every product story must have passing evidence before Gate E. This matrix is traceability, not permission to omit detailed rules from `features.md`.

## 8. Cross-sprint test matrix

| Concern | First established | Continuously required |
| --- | --- | --- |
| Format, lint, typecheck, builds | S01 | Every code sprint |
| Domain/state unit tests | S02/S07 | Every rule change |
| Database migrations/constraints | S02 | Every schema change |
| Cross-user authorization | S05 | Every user-owned API |
| Idempotency/concurrency | S02/S09 | Every lifecycle mutation |
| Curriculum validation | S04 | Every content release |
| Pronunciation approval | S04 | Every new audio asset |
| Responsive and keyboard UI | S03 | Every UI sprint |
| End-to-end browser flows | S05 | Each completed feature slice |
| Timezone/DST | S10 | Daily/weekly feature changes |
| Storage/request budget | S01/S04 | Data-intensive features |
| Full-story regression | S15 | Every release candidate |

## 9. Progress and evidence log

This table preserves the historical S00-S04 closeouts. Track future progress in the phase overview above and add one concise phase entry at phase closeout; do not add a row for every checkpoint.

| Work unit | Status | Decision/evidence links | Known follow-ups |
| --- | --- | --- | --- |
| S00 | Done | [Closeout review](docs/reviews/s00-closeout.md); [UI reference](docs/references/ui-reference.md); [decision register](docs/decisions/README.md) | Next permitted action: S01 contract pass only |
| S01 | Done | [Closeout review](docs/reviews/s01-closeout.md); [Gate A review](docs/evidence/s01/gate-a-review.md); [test report](docs/evidence/s01/test-report.md) | Next permitted action: S01A contract pass only |
| S01A | Done | [Closeout review](docs/reviews/s01a-s01b-closeout.md); [ADR-005](docs/decisions/005-supabase-migration.md); [Cloudflare results](docs/evidence/s01a/cloudflare-cpu.md) | Closed together with S01B |
| S01B | Done | [Closeout review](docs/reviews/s01a-s01b-closeout.md); [ADR-007](docs/decisions/007-vercel-hosting.md); [test report](docs/evidence/s01b/test-report.md) | Next permitted action: S02 contract pass only, when authorized |
| S02 | Done | [Closeout review](docs/reviews/s02-closeout.md); [test report](docs/evidence/s02/test-report.md); [database runbook](docs/runbooks/s02-database.md) | Next permitted action: S03 contract pass only, when authorized |
| S03 | Done | [Closeout review](docs/reviews/s03-closeout.md); [verification](docs/evidence/s03/verification.md); [ADR-015](docs/decisions/015-s03-font-delivery.md) | Next permitted action is the S04 contract pass with separate authorization |
| S04 | Done | [Closeout review](docs/reviews/s04-closeout.md); [verification](docs/evidence/s04/verification.md); [ADR-016](docs/decisions/016-s04-curriculum-publication.md); [ADR-017](docs/decisions/017-s04-pronunciation-delivery.md) | Next permitted action is the S05 contract pass with separate authorization. Wider curriculum production needs its own decision |
| P1 | Done | Gate C passed on local Clerk and disposable PostgreSQL for both reviewed tracks. The flow covered interrupted setup, deterministic placement, eligible ranking, lost-response confirmation retry, second-tab routing, and protected Home. Database tests verified atomic rollback and immutable track and placement. | Shared rollout needs migrations 0007–0010, an active reviewed release, and signed webhook configuration with rate limiting. Traditional launch readiness is pending. |
| P2 | Done | P2-A through P2-C passed locally. Both reviewed transit releases were activated on disposable PostgreSQL 17.12. Formatting, lint, typecheck, 95 repository tests, nine Chromium checks with the Clerk/API fixtures, and the Vercel build smoke test passed. | Shared rollout requires separate authorization and [receipt cleanup ownership](docs/decisions/011-s02-operation-idempotency.md). P3 owns teaching and the rest of the lesson mechanics. Settings owns later timezone edits. |
| P3 | Done | [Gate D](#gate-d--core-learning-loop-accepted) accepted on 2026-12-25. All four checkpoints passed locally along with the six-day transit loop, 112 repository tests, 16 Chromium checks, typecheck, lint, and the Vercel smoke build. | Supporting-character compound coverage, compatible sentence coverage for fresh bundles, native screen-reader verification, and deferred visual tweaks remain open. Shared rollout requires separate authorization. |
| S05 | Not started | — | — |
| S06 | Not started | — | — |
| S07 | Not started | — | — |
| S08 | Not started | — | — |
| S09 | Not started | — | — |
| S10 | Not started | — | — |
| S11 | Not started | — | — |
| S12 | Not started | — | — |
| S13 | Done | P3-A implementation and local verification are recorded above. The owner authorized P3-B. | Resolve the supporting-character compound gap. |
| S14 | Done | Local reducer, PostgreSQL, and Chromium evidence above. The owner authorized P3-C. | Native screen-reader verification and deferred visual tweaks. |
| S15 | Done | Both reviewed transit releases were activated locally. The automated end-to-end walkthrough used Simplified Mandarin. The owner authorized P3-D. | Narrow fixture sentence coverage remains open. |
| S16 | Done | The six-day database loop and ordinary and achievement browser paths passed. The project owner accepted Gate D. | Shared rollout requires separate authorization. |
| S17 | Not started | — | — |
| S18 | Not started | — | — |
| S19 | Not started | — | — |
| S20 | Not started | — | — |
| S21 | Done | Activity history, saved reports, and permitted settings passed local verification and owner review. Shared Supabase migrations completed through 0021. | PR #17 merged and Vercel reported a successful deployment. |
| S22 | Verifying | [P5 contract and checkpoint evidence](#p5-contract-pass) | The [release checklist](docs/evidence/p5-release-checklist.md) is ready for owner review. Launch content, native accessibility, hosted checks and owner gates remain open. |

## 10. Prompt boundary template

Use a prompt shaped like this for implementation work:

```text
Work only on Phase Pn, checkpoint <name> from milestone.md.

Read features.md, specs.md, milestone.md, and relevant accepted decision records.
State the assumptions and exact files/contracts in scope before editing.
Do not begin another checkpoint or phase.
Preserve unrelated user changes.
Run the tests required by this pass.
Report acceptance criteria addressed, evidence, remaining criteria, and blockers.
Do not mark the phase Done unless its full definition of done and phase gate pass.
```

For a closeout prompt:

```text
Audit Phase Pn only against its acceptance criteria and global definition of done.
Fix only in-scope defects required for those criteria.
Run the required verification, update the evidence log and relevant docs, then stop.
Do not start the next phase.
```

## 11. Future roadmap boundary

The following may receive separate roadmaps only after the web MVP reaches Gate E:

- Expo native mobile application.
- Home/lock-screen widget.
- Push notifications beyond the approved daily reminder.
- Japanese curriculum.
- Offline lesson/practice synchronization.
- Handwriting or stroke-order practice.
- Dark mode.

They are not hidden acceptance criteria for any sprint above.
