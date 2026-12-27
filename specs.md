# Unwash Technical Specification — Working Draft v0.1

This document proposes the technical foundation for the product in `features.md`. It is intentionally opinionated enough to build from, while marking decisions that can safely wait.

## AI agent usage contract

**Primary audience:** AI agents designing, implementing, reviewing, testing, or operating Unwash. Prefer explicit contracts, stable identifiers, bounded assumptions, and verifiable behavior over implicit convention.

- Read `features.md`, this file, and the active portion of `milestone.md` before changing application code.
- `features.md` is authoritative for product behavior. This file is authoritative for accepted technical constraints and architecture. `milestone.md` controls current implementation scope and sequencing.
- A decision marked **Accepted** must be followed unless new evidence is documented and the decision is deliberately revised. A decision marked **Proposed** must be validated and may change through a recorded decision.
- Conceptual table names, API names, JSON samples, and repository layouts express required responsibilities and boundaries; they become exact contracts only when committed as schemas, migrations, types, or tests.
- Product invariants, authorization boundaries, transactionality, idempotency, portability, and data-retention rules must not be weakened as an implementation shortcut.
- Do not add infrastructure, dependencies, abstraction layers, or deferred capabilities without a current sprint requirement and a documented justification.
- When implementation evidence conflicts with this specification, stop the affected work, record the evidence and impact, update the relevant decision/specification, and only then continue.

## 1. Goals and constraints

### Product constraints

- Ship a mobile-first web application first.
- Make a future iOS/Android app an additional client, not a backend rewrite.
- Require an account before onboarding or learning.
- Keep lesson behavior deterministic and recoverable across refreshes and devices.
- Support Simplified and Traditional Mandarin as separate tracks in v1.
- Keep the curriculum model capable of supporting Japanese later without pretending the two languages have identical learning rules.
- Optimize for a small team: managed services, one primary language, and minimal infrastructure.

### Technical principles

1. **The server owns learning state.** A client may optimistically animate an answer, but it does not decide that a lesson, character, or milestone is complete.
2. **Business rules are framework-neutral.** Placement, queue ordering, pass counts, review eligibility, and milestone progress live in plain TypeScript packages, not React components or API route handlers.
3. **Mobile uses the same API.** All state-changing behavior is available through the authenticated HTTP API; core product behavior never exists only inside the web client.
4. **Content is versioned.** Curriculum changes must not silently alter a lesson already assigned to a user.
5. **Store facts, derive displays.** Persist attempts, state transitions, and lesson assignments; derive progress bars and summaries where practical.
6. **Prefer boring infrastructure.** Do not add queues, Redis, GraphQL, microservices, or a CMS until a measured need exists.

## 2. Recommended stack

| Area | Choice | Why |
| --- | --- | --- |
| Language | TypeScript, strict mode | Shared types and domain logic across web, API, and future mobile app. |
| Repository | pnpm workspace + Turborepo | Establishes package boundaries now and accommodates an Expo app later. |
| Web | React + Vite + React Router | A fast mobile web client without paying for unnecessary server rendering; deploys as static assets and keeps the UI independent from the API. |
| Mobile later | Expo + React Native + Expo Router | Reuses TypeScript, API client, validation, domain rules, and design tokens while allowing native UI. |
| API | tRPC over HTTP on Hono in a Vercel Node function + TanStack Query | End-to-end typed API usable by both React web and React Native without code generation. |
| Validation | Zod at API and content-import boundaries | Runtime validation where TypeScript alone cannot help. |
| Authentication | Clerk | React and Expo SDKs avoid building identity, session, recovery, and OAuth flows. |
| Database | PostgreSQL on Supabase | Relational integrity and transactions fit lesson state; managed Postgres with no published compute-hour limit on its free plan. S01 ran on Neon; S01A and S01B moved to Supabase and verified it (ADR-005). The API uses a small reused pool through Supabase's transaction pooler (ADR-008). |
| ORM/migrations | Drizzle ORM + Drizzle Kit | SQL-shaped, typed schema and migrations without hiding relational behavior. |
| Object storage | Cloudflare R2 behind a custom media domain | S3-compatible storage for pronunciation and milestone audio with low coupling to the app host. |
| Styling | Tailwind CSS for web + CSS custom-property design tokens | Fast web implementation while keeping colors, spacing, radii, and typography portable. |
| Component primitives | Radix primitives where useful; project-owned components | Accessible behavior without committing the future native app to a web component library. |
| Forms | React Hook Form + Zod | Useful for onboarding/settings; lesson interactions should use focused local state instead. |
| Testing | Vitest + Testing Library + Playwright | Fast domain tests, component tests, and critical browser-flow coverage. |
| Error monitoring | Sentry | Client/server exceptions, release tracking, and performance traces. |
| Product analytics | PostHog, with autocapture disabled | Explicit, privacy-conscious events for funnel and lesson analysis. |
| Hosting/CI | Vercel Hobby + GitHub Actions | Free hosting without a 10 ms per-request CPU limit; functions run in the database's region. Non-commercial use only (ADR-007). |

Use the current stable releases when the project is scaffolded and pin them in the lockfile. Pin the active Node.js LTS in `.nvmrc` and `package.json#engines`; do not write major-version assumptions into application code.

### Why not make the web app an Expo web app?

Sharing every UI component sounds attractive but usually forces compromises in typography, accessibility, routing, and server rendering. Unwash should share the parts that are genuinely portable—domain logic, API types, validation, query keys, tokens, icons, and content types—while building a polished web UI now and native screens later.

### Why a separate API boundary?

An authenticated single-page application does not need server-rendered learning screens. Keeping the web client static makes hosting cheaper and ensures the future native client is a first-class consumer rather than an afterthought. tRPC remains ordinary HTTP, gives both clients an authenticated API, and keeps inputs and outputs typed. If a public or third-party API is ever required, add a small versioned REST/OpenAPI surface then; it is not needed for v1.

## 3. Repository layout

Create the monorepo from the beginning. `apps/web` and `apps/api` ship initially; `apps/mobile` is added later.

```text
unwash/
  apps/
    web/                    # React/Vite web client
    api/                    # Hono API, tRPC HTTP handler, and Vercel entry
    mobile/                 # Added later: Expo app
  packages/
    api/                    # tRPC routers, auth context, API input/output schemas
    db/                     # Drizzle schema, migrations, queries, transactions
    domain/                 # Pure learning rules and state transitions
    curriculum/             # Content schemas, importers, validators, seed tooling
    api-client/             # Shared tRPC/TanStack Query client configuration
    design-tokens/          # Colors, type scale, spacing, radii, motion constants
    config/                 # Shared TypeScript, ESLint, and test configuration
  content/
    source/                 # Version-controlled curriculum source files
    fixtures/               # Small test curricula
  docs/
    decisions/              # Short architecture decision records as choices change
```

`packages/domain` must not import React, Hono, Cloudflare, Clerk, Drizzle, or browser APIs. It accepts plain data and returns decisions or state transitions. Database transactions in `packages/db` apply those decisions atomically.

## 4. System architecture

```text
Static React web app ─────┐
                          ├─ HTTPS/tRPC ─ Vercel function ── domain services ─ PostgreSQL
Expo mobile app (later) ──┘                         │
                                                   ├─ Clerk token verification
                                                   └─ R2 audio URLs
```

Start as a **modular monolith**: one repository, one small API deployment, one static web deployment, and one database. Package boundaries are for clarity and reuse, not independent services.

### Request flow

1. Clerk establishes the session in the web or Expo client.
2. Both clients obtain a short-lived Clerk session token and send it as a bearer token to the API.
3. The API context verifies the session and exposes only the authenticated Clerk user ID.
4. The service layer loads the local user record and performs authorization by `user_id` on every query/mutation.
5. A transaction validates the requested state transition, writes current state, and appends a learning event.
6. The API returns the canonical new state. The client invalidates or updates the relevant TanStack Query cache.

Never accept a `userId` from the client for user-owned operations.

## 5. Authentication and accounts

### Clerk configuration

Accepted v1 sign-in methods:

- Email one-time code (primary passwordless path).
- Google sign-in.

Do not offer passwords or additional social providers in v1. Revisit Sign in with Apple when native app planning begins.

Use Clerk's prebuilt sign-in UI initially, themed to match Unwash. A fully custom auth flow adds little product value during the MVP.

### Local user record

Clerk is the identity provider, not the product database. Store a local `users` row keyed by an internal UUID with a unique `clerk_user_id`. Product preferences, placement, timezone, and progress stay in Postgres, not Clerk public/private metadata.

Creation must be idempotent:

- A verified Clerk webhook creates/updates the local row.
- Each authenticated product API request resolves the local user once with `ensureUser` so a delayed webhook cannot block onboarding. S05 implements account provisioning and webhook handling under [ADR-010](docs/decisions/010-s02-clerk-user-lifecycle.md).
- Account deletion webhook starts the defined deletion/anonymization flow.

Verify webhook signatures and make webhook handlers safe to retry.

### Authorization

- All learning routes require authentication.
- Every user-owned table is reached through the authenticated local `user_id`.
- Admin/content-import operations use a separately checked role and are never inferred from client state.
- Do not depend on hidden UI for access control.

## 6. Data model

Use UUIDv7-style sortable IDs where supported by the chosen library, UTC `timestamptz` timestamps, and explicit database constraints. The list below is conceptual; final column names belong in the Drizzle schema.

The [S02 contract](docs/contracts/s02-contract.md#schema-contract) and [closeout schema review](docs/reviews/s02-closeout.md#physical-schema-review) document the shipped foundation. PostgreSQL stores Simplified and Traditional as separate tracks. A level is identified by its track and ordinal.

### Identity and setup

**`users`**

- `id`, `clerk_user_id`, `timezone`, `locale`
- `onboarding_status`, `created_at`, `updated_at`, `deleted_at`

**`learning_profiles`**

- `user_id`
- `track_id` (Simplified Mandarin or Traditional Mandarin for v1)
- `pronunciation_system` (`pinyin` or `zhuyin`)
- `start_level_ordinal`, `target_level_ordinal`, `daily_bundle_size`
- `placement_algorithm_version`, `placement_locked_at`, `learning_started_at`

The track and placement are enforced as immutable after `learning_started_at` for v1. Daily bundle size remains editable.

**`diagnosis_sessions` / `diagnosis_responses`**

- Store the questionnaire/content version, individual answers, unknown character selections, derived recommendation, and confirmation time.
- Keep raw answers so placement changes can be audited and the algorithm can be evaluated later.

**`user_milestone_priorities`**

- `user_id`, `milestone_id`, `rank`
- Unique constraints prevent duplicate milestones and ranks per user.

### Curriculum

**`tracks`** — language/script learning tracks, not just display variants.

**`levels`** — ordered proficiency bands (HSK today; a different system may be used for Japanese).

**`characters`** — stable language-specific grapheme records.

**`track_characters`**

- Track-specific level, pedagogical reading, gloss, sort metadata, and curriculum version.
- A character can have more than one reading; the lesson item explicitly selects the reading being taught.

**`character_readings`** — romanization/phonetic value, audio asset, dialect/voice metadata.

**`compounds` / `character_compounds`** — written form, pronunciation, display order; English translation optional by context.

**`sentences` / `sentence_characters`** — curated reading sentences with exact character spans and prerequisite metadata.

**`milestones` / `milestone_characters`** — eligibility range, description, real-world action prompt, and prioritized content mapping.

**`curriculum_releases`** — immutable version and publication metadata.

Do not generate teaching sentences with an LLM at request time. Curate and validate them so level, script, segmentation, and meaning are predictable.

### Learning state

**`user_characters`** is the current-state projection:

- `user_id`, `track_character_id`
- `state`: `queued`, `assigned`, or `learned`
- `queue_priority`, `learned_at`, `last_reviewed_at`
- Unique `(user_id, track_character_id)`

“Re-queued” is an event/reason, not a permanent separate state; its current state is `queued`.

**`character_requeues`**

- One row per character sent back outside a lesson: user, operation, character, source (`library`, `practice`, or `sunday`), and timestamp. One save can send back several characters. Weekly counts add these to the re-queue events recorded in lessons.

**`lesson_instances`**

- One row per user and local lesson date, unique `(user_id, local_date)`.
- timezone used, curriculum release, status, current section, completion time
- Assignment happens lazily on first lesson open, inside a transaction.

**`lesson_items`**

- Immutable snapshot of assigned characters/review items, their order, source/reason, and replacement relationship.
- Keeps an already-started lesson stable if curriculum or priorities later change.

**`lesson_section_progress`**

- Completed-section checkpoints only.
- Transient progress inside the current section stays client-side and may be lost exactly as the product spec describes.

**Lock-In section state**

- Per-item `pass_count` exists only in the client's current-section reducer and is constrained to `0..3`.
- This state is intentionally not persisted because leaving an unfinished section restarts that section according to the product specification.
- When every item reaches three passes, the client sends one idempotent section-completion mutation. The server validates that the lesson is in the correct section and records the completed checkpoint, not every card flip.

**`practice_attempts`**

- Bounded recent attempts for This Week's Flashcards (All Flashcards answers are not stored): character, result, mode, timestamp, and pass identifier. The client submits a batch every ten answers, when a pass ends, when the learner leaves, and after a difficulty decision. `mode` is always `today`, a value that predates the weekly deck. [ADR-019](docs/decisions/019-p4-practice-attempt-batches.md)
- The week is Monday to Sunday in the learner's timezone, by lesson completion time. The deck supplies each character's results since its latest completed lesson or its last difficulty decision, whichever is later. The client opens the popup immediately on the third miss within a five-appearance window, and the server checks the window again before recording the decision in `practice_decisions`.
- Each saved pass deletes that learner's attempts and decisions older than 35 days. The operator retention pass applies the same cutoff across accounts, including inactive learners. [Database runbook](docs/runbooks/s02-database.md#retention-maintenance).
- Keep only the detail needed for the rolling window and the current weekly report. Aggregate counts into the report and remove detailed practice attempts after 35 days; indefinite card-level practice history is not a product requirement and would waste the free database allowance.

**`learning_events`**

- Append-only audit/history record: event type, user, character/lesson references, timestamp, reason, and small versioned JSON payload.
- Examples: `character_assigned`, `marked_already_known`, `lock_in_passed`, `character_learned`, `character_requeued`, `lesson_completed`, `milestone_completed`.
- Current product state still lives in normal tables; this log exists for weekly metrics, debugging, and later analysis.
- Retain durable lifecycle events such as learned/re-queued/milestone state. The operator can compact assignment and completion events older than 90 days for completed lessons with a saved report covering the event and completion week. Do not duplicate every flashcard answer in this table.

**`weekly_reviews`**

- The open Sunday review: week start, timezone, and the fixed card list with each character's release. It is deleted when its report is saved or when a later week's review opens.

**`weekly_reports`**

- One row per user and week. Snapshot generated when Sunday review completes: week start, counts, milestone progress, and schema version. The runtime role can insert and read reports but cannot change or delete them.
- Past reports remain historically stable even if later data changes.

### Required indexes

At minimum:

- Unique Clerk identity and lesson-per-local-date constraints.
- `(user_id, state, queue_priority)` on `user_characters`.
- `(user_id, occurred_at)` and `(user_id, event_type, occurred_at)` on `learning_events`.
- `(user_id, track_character_id, occurred_at desc)` on `practice_attempts`.
- Curriculum lookup indexes by track, level, milestone, and release.

## 7. Core server behavior

### Local day and lesson lock

- Store the user's IANA timezone (for example, `America/Vancouver`), never only a numeric UTC offset.
- Save valid browser detection automatically on first learning access. Ask for a timezone if detection or validation fails. [ADR-018](docs/decisions/018-learning-day-timezone.md)
- Convert the server's current instant to the profile timezone to obtain `local_date` and weekday.
- The unique lesson constraint makes “one per day” race-safe across tabs and devices.
- Record the timezone on each lesson instance so history does not shift later.
- For v1, timezone changes take effect on the next unassigned day. Rate-limit suspicious repeated changes rather than inventing complex anti-cheat rules.
- The countdown is a display derived from the server-returned next unlock instant; the browser clock is not authoritative.

No midnight cron job is needed. Create a daily lesson or Sunday review the first time the user opens it.

### Daily assignment

Within one database transaction:

1. Find or create today's lesson instance.
2. Select eligible queued characters within the locked HSK range.
3. Order by the user's current milestone priorities, then re-queue priority, curriculum order, and a stable final tie-breaker.
4. Create immutable lesson items up to `daily_bundle_size`.
5. Mark those characters assigned.
6. Append assignment events.

When “Already Know” is selected, atomically mark that item learned, append its required review eligibility, and pull the next eligible replacement. A unique client operation ID prevents double replacements on retry.

### Sunday review

- The first open on the learner's local Sunday fixes the review list. No lesson is assigned.
- Finishing commits the send backs and the report in one transaction. The first saved report stands across devices.
- A review opened on Sunday can be finished until the end of the next local day and is reported for the week it started in.

### Section navigation

- The server stores only the last completed checkpoint.
- Moving backward calls a mutation that deletes/resets affected incomplete derived progress in a transaction after the client confirms the warning.
- The API validates allowed state transitions; clients cannot jump directly to lesson completion.

### Queue and lifecycle

Implement lifecycle changes as named domain commands such as:

- `assignCharacter`
- `markAlreadyKnown`
- `completeLockInSection`
- `completeContextReading`
- `sendBackToLearn`
- `completeLesson`

Each command validates the prior state, returns a typed result, and writes a corresponding event. Re-queued characters receive a bounded priority boost near the front without disrupting already assigned lessons.

### Milestones

Milestone completion is calculated from learned characters required by that milestone and scoped to the user's track/range. Completion is persisted once, with a unique `(user_id, milestone_id)` constraint, so retries cannot replay the achievement. Reordering milestones affects future queue selection only.

## 8. API shape

Initial tRPC routers:

```text
auth.me
onboarding.getState
onboarding.saveDiagnosisAnswer
onboarding.confirmPlacement
onboarding.savePlan
onboarding.rankMilestones
home.getDashboard
home.setInitialTimezone
home.getActivityMonth
lesson.getToday
lesson.startOrResume
lesson.recordWarmupDecision
lesson.markAlreadyKnown
lesson.completeLearnSection
lesson.completeLockInSection
lesson.completeContextReading
lesson.navigateBack
lesson.complete
practice.getWeekDeck
practice.getAllDeck
practice.recordPass
library.listCharacters
library.sendBackToLearn
weekly.openReview
weekly.completeReview
weekly.getReport
settings.get
settings.updateBundleSize
settings.reorderMilestones
settings.updateTimezone
```

The [P4-E contract](docs/contracts/p4-e-contract.md) specifies activity history, report lookup, editable settings, and timezone cutover behavior.

Use cursor pagination for the character library. Define explicit API error codes such as `LESSON_ALREADY_COMPLETE`, `INVALID_SECTION_TRANSITION`, and `CHARACTER_STATE_CONFLICT`; do not make clients parse human-readable messages.

Every mutation that can be repeated due to a retry accepts a UUIDv7 `operationId`. The S02 helper records the result within the same transaction as the change and accepts matching retries for 48 hours. It rejects conflicting inputs and expired IDs. Use it or an equivalent operation-specific guarantee for section checkpoints, replacements, lesson completion, practice attempts, and re-queue actions. [ADR-011](docs/decisions/011-s02-operation-idempotency.md).

## 9. Client architecture

### Web application

- Build a static React/Vite application with React Router route groups for public, onboarding, and authenticated learning screens.
- TanStack Query owns server state; local component/reducer state owns unrevealed cards and in-section UI state.
- Do not introduce a global client store initially. Add Zustand only if real cross-screen ephemeral state emerges.
- Keep lesson flows as explicit reducers/state machines, not a collection of loosely related booleans.
- Serve the web assets and `/api` routes from the same Vercel project and domain where practical. Same-origin deployment avoids unnecessary CORS and cookie/security complexity while preserving a real HTTP API for mobile.
- Keep a small static landing page for metadata and search visibility; authenticated learning screens do not require SSR.

### Future Expo application

The mobile app reuses:

- Clerk identity and the same Clerk application/environment.
- `packages/api-client` and tRPC router types.
- TanStack Query hooks and cache conventions.
- Domain helpers safe for presentation, Zod schemas, design tokens, and icons.
- The same R2 media URLs and content identifiers.

It does **not** reuse web React components, DOM primitives, CSS, or browser audio code. Use `expo-secure-store` through Clerk's Expo integration for mobile session storage.

### Responsive/PWA scope

Build responsive mobile web and include a web manifest and appropriate icons. Do not promise offline lessons in v1. A service worker caching mutable lesson/API responses creates correctness risks; offline support should be a separate, designed feature with synchronization rules.

## 10. Design system implementation

- Define semantic tokens such as `surface-paper`, `text-charcoal`, `action-jade`, `feedback-missed`, and `border-subtle`; do not scatter literal colors.
- Export tokens as CSS variables for web and TypeScript values for future native use.
- Use a modern UI font plus explicitly selected Simplified/Traditional Chinese font stacks. Test fallback glyph consistency on Windows, macOS, iOS, and Android.
- Meet WCAG AA contrast and keyboard behavior even though the primary layout is mobile-first.
- Respect reduced-motion preferences; confetti and milestone audio must be optional and restrained.
- Provide visible focus, minimum touch targets, and screen-reader labels for audio/reveal controls.
- The writing grid is a reusable visual component, not baked into character images.

## 11. Audio and curriculum pipeline

### Audio

- Store immutable, content-hashed audio objects in R2 and serve them through a custom media domain.
- Store an explicit asset reference on a character reading; never construct filenames from user-visible Pinyin.
- Prefer curated or licensed recordings. If TTS is used to bootstrap content, generate it ahead of release and review it; do not call TTS during lessons.
- Encode a broadly supported format (AAC/M4A or MP3) and optionally WebM/Opus for web optimization after measuring need.
- Clients preload only the next likely clip and audio never autoplays.

#### Audio sourcing options

| Option | Advantages | Disadvantages | Fit for Unwash |
| --- | --- | --- | --- |
| Commission human recordings | Best control over pedagogical pronunciation, tone, pacing, accent, and brand warmth; a speaker can intentionally handle polyphonic characters and neutral tone. | Highest cost and longest lead time; needs scripts, contracts granting commercial reuse, studio consistency, editing, retakes, and ongoing work whenever content changes. | Best long-term quality, but heavy for an MVP. |
| Reuse openly licensed human recordings | Existing pronunciation by human speakers and reusable under explicit terms. | Check clip-level rights, attribution, tones, accent and coverage. | Selected for S04 and the v1 starting catalog. |
| Pre-generate neural TTS | Low marginal cost, consistent voice and broad coverage. | Polyphonic characters, neutral tone and prosody require careful review. Provider terms and availability can change. | Future option requiring a separate decision. |
| Volunteer recordings | Can fill gaps in openly licensed collections. | Requires a willing speaker, written recording permission and the same listening review. | Separate authorization if needed. |

**Accepted v1 approach:** select existing openly licensed human Mandarin recordings. Record the exact numbered Pinyin, the clip's source and license, and the attribution and restrictions that apply to redistribution. A fluent/native Mandarin reviewer listens to every distinct clip and approves its intended use. Seek another licensed clip when the reading or audio quality fails. Hold the affected reading when no clip is suitable.

Keep source selection and review outside runtime. Store approved files in R2 so playback depends only on the approved media delivery path. Any future synthesis requires separate approval, explicit pronunciation control and a manually enforced budget below the provider's verified free allowance.

Each audio manifest entry should record `source`, `provider_or_speaker`, `voice_version`, `reviewer`, `reviewed_at`, `license_reference`, and the exact text/reading used to generate or record it.

### Authoring

For the MVP, keep curriculum source in version-controlled CSV/JSON files plus media manifests. Provide scripts that:

1. Validate files against Zod schemas.
2. Validate references, duplicate characters, level/range rules, sentence spans, and required audio.
3. Produce a reviewable diff against the currently published release.
4. Import a new immutable curriculum release transactionally.

Add a CMS only when non-technical editors need frequent independent publishing. An internal admin UI is also out of scope for the first build.

## 12. Security, privacy, and reliability

- Keep all secrets server-side; expose only Clerk's publishable key and other explicitly public client configuration.
- Validate every external input with bounded lengths and enums.
- Use parameterized queries through Drizzle and database constraints as the final integrity layer.
- Apply rate limits to diagnosis writes, practice attempts, audio URL signing if used, and webhook endpoints. A database-backed or provider rate limiter is sufficient initially; do not add Redis only for this.
- Set restrictive CSP, frame, referrer, and permissions headers. Allow media only from the chosen media domain.
- Avoid storing sensitive identity information that Clerk already owns. Store only what the learning product needs.
- Analytics events use the internal user ID or an analytics pseudonym, never email addresses or lesson text entered by a user.
- Define account export/deletion behavior before launch. Deletion must cover Postgres, analytics identity, and any user-generated objects.
- Keep encrypted backups of the shared Supabase database on the owner's Windows PC. Verify a fresh application-schema archive and confirm the recurring schedule before friends sign in. Rehearse a restore before production launch. [ADR-014](docs/decisions/014-s02-free-tier-backups.md).

### Concurrency and retries

Mobile networks retry. Users double-tap. Multiple tabs exist. Correctness therefore relies on:

- Database transactions and unique constraints.
- Optimistic concurrency or prior-state checks on lifecycle transitions.
- Idempotency keys on mutations.
- Canonical server responses after each mutation.

## 13. Observability and analytics

### Operational telemetry

- Structured server logs with request ID, internal user ID where appropriate, procedure name, duration, and error code.
- Never log Clerk tokens, diagnosis payloads in full, or secret values.
- Sentry source maps for web/client/server releases.
- Health checks for application and database connectivity.
- Alerts for elevated API error rate, lesson-creation failure, webhook failure, and content-import failure.

### Product events

Use a small explicit event dictionary, for example:

- `signup_completed`
- `diagnosis_started` / `diagnosis_completed`
- `onboarding_completed`
- `lesson_started` / `lesson_resumed` / `lesson_completed`
- `lesson_section_completed`
- `character_marked_already_known`
- `character_sent_back`
- `difficulty_prompt_shown` / `difficulty_prompt_resolved`
- `weekly_review_completed`
- `milestone_completed`

Server-side events are authoritative for completions. Client events may describe UI exposure. Document event properties and versions; disable broad DOM autocapture to avoid collecting learning content accidentally.

## 14. Testing strategy

### Unit and property tests

Give the highest coverage to `packages/domain`:

- Queue ordering and milestone priority changes.
- Pass-3 rotation and missed-card behavior.
- Rolling three-misses-in-five logic, including three consecutive misses.
- Already-known replacement behavior.
- Two-day and Sunday eligibility across timezones and DST.
- Character lifecycle transition invariants.
- Placement scoring against fixed fixtures.

Use property-based tests for queue/state-machine invariants if the rule implementation becomes non-trivial.

### Integration tests

Run against an isolated Postgres database:

- Concurrent creation still yields one daily lesson.
- Retried mutations do not double-increment or double-assign.
- Lesson completion, learning events, and milestone completion commit atomically.
- Authorization prevents cross-user reads and writes.
- Curriculum imports are all-or-nothing.

### End-to-end tests

Playwright covers a small critical matrix:

- Sign in → onboarding → first lesson.
- Exit/resume at each checkpoint.
- Already-known replacement.
- Lock-In Review with misses.
- Context demotion and lesson completion.
- Sunday empty and non-empty review.
- Reordering milestones affects only future assignments.

Use Clerk's supported testing helpers and separate test credentials. Test the narrow mobile viewport first, plus one desktop viewport and major browser engines.

## 15. Free-tier capacity plan

The goal is a genuine $0 infrastructure bill during development and an early public beta, with a design that fails visibly rather than creating surprise charges. Free tiers are quotas, not production SLAs, and providers may change them. Recheck the linked pricing pages before launch.

### Current service allowances to design around

| Service | Free allowance relevant to Unwash | Primary risk |
| --- | --- | --- |
| Vercel Hobby | 1 million function requests, 4 CPU-hours, and 360 GB-hours of memory a month | API request volume. Exceeding a limit can pause the whole site. Non-commercial use only. Keep curriculum generation/imports out of requests. |
| Clerk | 50,000 monthly retained users per application | Paid features or growth beyond the retained-user allowance, not basic email/Google auth. |
| Supabase | 500 MB database storage, 5 GB egress, and 2 active projects | Storage/event growth and egress will likely bind first. Low-activity free projects pause after about a week and need a manual resume; free projects have no automatic backups. |
| Cloudflare R2 | 10 GB storage, 1 million Class A writes, 10 million Class B reads/month, and free egress | Very safe for immutable short audio, but monitor read count. Use Standard storage because the free tier does not apply to Infrequent Access. |
| Google Cloud TTS | A monthly free synthesis allowance varies by voice; current Neural2 allowance is far above the few thousand characters needed for a curriculum release | Billing must be enabled and pricing can change. The generation script must impose its own hard character ceiling. |
| PostHog | 1 million analytics events/month on Free | Over-instrumentation. Keep the explicit event dictionary small and set billing limits/no-overage behavior. |
| Sentry | Free Developer plan for one developer with limited telemetry | Sample traces and cap noisy errors; application correctness cannot depend on telemetry ingestion. |

Vercel Hobby's terms allow only personal or non-commercial use. The user does not plan to earn money from Unwash; ads, subscriptions, or other income require a new hosting decision first. Clerk production requires a domain the user owns, which is an unavoidable external cost and is not included in the $0 infrastructure target. Native app-store developer accounts will also be separate future costs.

### Early-scale planning envelope

Design and load-test the v1 system for the following conservative envelope while remaining below free-tier hard limits:

- Up to **1,000 daily active users** and fewer than **30,000 retained users/month**.
- At most **23 API requests per active learner/day** after section-level batching: about 700,000 requests/month at 1,000 DAU, 70% of the Vercel Hobby allowance.
- At most **30 audio plays per active learner/day**: about 900,000 R2 reads/month at 1,000 DAU.
- At most **10 product analytics events per active learner/day**: about 300,000 PostHog events/month at 1,000 DAU.
- Compact API responses, bounded attempt retention, and less than 500 MB of total indexed Postgres data.

These are engineering budgets, not a promise that every provider will sustain exactly 1,000 DAU for every usage pattern. Test with realistic lesson traffic before opening access.

### Cost controls

- Expose a small internal usage dashboard or documented monthly checklist for Vercel requests and CPU time, Supabase storage/egress, Clerk retained users, R2 reads/storage, and analytics events.
- Alert at 60% and 80% of any available quota where the provider supports alerts.
- Prefer hard usage caps/drop behavior over automatic overage for analytics and monitoring.
- Make TTS generation an offline, manual release command with no production credentials in the runtime application.
- Cache immutable audio publicly with long-lived content-hash URLs so repeat playback does not reach application code.
- Submit lesson work once per completed section, not once per card. Submit practice attempts every ten answers, at the end of a pass, on exit, and after a difficulty decision. The client counts misses during a pass so the difficulty prompt can appear immediately, and the server confirms the decision ([ADR-019](docs/decisions/019-p4-practice-attempt-batches.md)).
- Review storage growth monthly. Detailed practice rows expire after 35 days and high-volume operational events after 90 days once weekly snapshots exist.
- Review sustained usage at 70% of a hard quota and reduce load or pause expansion to keep the project within its free-plan limits. Any paid upgrade requires the project owner's approval.

## 16. Environments and delivery

Maintain `local`, `preview`, and `production` environments with separate Clerk instances/keys, analytics projects, and storage prefixes or buckets. Local work and CI use disposable Postgres. One Supabase project serves the test site and becomes production (user decision, ADR-005). Merging to `main` deploys automatically. Only that branch deploys with the live database credential (ADR-007).

CI for every pull request:

1. Dependency lockfile check.
2. Format/lint.
3. Typecheck.
4. Unit and integration tests.
5. Curriculum validation.
6. Production build.
7. Playwright smoke tests against the preview deployment.

Database migrations are committed SQL artifacts. An operator applies them manually over a verified direct or session-pooler connection before merging code that depends on them. The Vercel API uses a separate restricted login through the transaction pooler. Use compatible expand, migrate, and retire steps for schema changes. [Database runbook](docs/runbooks/s02-database.md).

## 17. Build phases

### Phase 0 — Foundation

- Scaffold monorepo, React/Vite web app, Hono API, shared packages, CI, environments, and design tokens.
- Integrate Clerk and create the local user upsert/webhook flow.
- Establish Drizzle migrations and curriculum validation/import fixtures.

### Phase 1 — Content and onboarding

- Curriculum schema and first immutable release.
- Diagnosis, placement, learning plan, milestone ranking, and locked profile rules.
- Authenticated responsive application shell.

### Phase 2 — Daily learning loop

- Home dashboard and lazy daily assignment.
- Warmup, Learn, Lock-In Review, context reading, checkpoints, and completion.
- Character lifecycle events and milestone completion.

### Phase 3 — Practice and weekly loop

- This Week's Flashcards, All Flashcards deck/library, difficulty window, manual re-queue.
- Sunday review, report snapshots, and activity calendar.

### Phase 4 — Production hardening

- Accessibility review, browser/device testing, rate limits, analytics QA, restore test, performance budgets, and account deletion.
- Validate the full 10–15 minute lesson with real curriculum and representative devices.

### Later — Native mobile

- Add `apps/mobile` with Expo Router and Clerk Expo.
- Reuse the API/domain/tokens; implement native screens and audio.
- Add push notifications or widgets only after separately defining their low-pressure product behavior.

## 18. Decisions and open questions

### Recommended decisions to accept now

| Decision | Recommendation | Status |
| --- | --- | --- |
| Web framework | React + Vite + React Router | Proposed |
| Future native framework | Expo / React Native | Proposed |
| Authentication | Clerk | Proposed |
| API | tRPC + TanStack Query | Proposed |
| Database | Supabase PostgreSQL + Drizzle | Accepted; verified in S01B (ADR-005) |
| Audio storage | Cloudflare R2 | Proposed |
| Curriculum authoring | Version-controlled files and validated imports | Proposed |
| Architecture | Modular monolith in a pnpm/Turborepo monorepo | Proposed |
| v1 sign-in methods | Clerk email one-time code + Google | Accepted |
| HSK curriculum | Current HSK 3.0 scope + original Unwash heritage-speaker ordering + legacy crosswalk | Accepted |
| Audio | Openly licensed human pronunciation recordings with explicit Pinyin, attribution and mandatory listening review | Accepted |
| Production hosting | Vercel Hobby, non-commercial use only | Accepted; verified in S01B (ADR-007) |

### HSK curriculum baseline options

| Option | Advantages | Disadvantages | Recommendation |
| --- | --- | --- | --- |
| Legacy HSK 1–6 (often called HSK 2.0) | Familiar to many learners and teachers; smaller early levels; existing books and datasets are plentiful; matches many current examples in `features.md`. | Being replaced by HSK 3.0; only six levels; much weaker long-term positioning; third-party datasets frequently have unclear provenance. | Do not make this the canonical new curriculum. A placement crosswalk may still be useful. |
| 2021 `GF0025-2021` education standard | Official three-stage, nine-band framework with explicit cumulative characters, words, grammar, and skills; useful as a broad curriculum reference. | It is an education/proficiency standard, not exactly the final exam syllabus; its large lists and level boundaries are demanding; source material is not packaged as clean application data. | Use as a secondary reference and for auditing coverage. |
| Current HSK 3.0 exam syllabus | Current official test direction; levels 1–6 plus combined 7–9; publishes tasks, topics, vocabulary, grammar, and characters; best future recognition. | Newer and less familiar; substantially changes early-level scope; clean reusable datasets are immature; official publishing/trademark permissions need review. | Recommended authoritative HSK scope/version. |
| Fully custom heritage-speaker curriculum | Can prioritize reading, frequency, family messages, menus, phone UI, and spoken familiarity instead of general second-language exam preparation. | Requires original research and validation; loses immediate meaning of HSK labels; placement and progress cannot honestly claim HSK equivalence without a maintained mapping. | Use for ordering and milestones, not as a replacement for the HSK scope. |

**Recommendation:** use the current HSK 3.0 exam syllabus as the versioned scope taxonomy, then create an original Unwash ordering inside each level based on character frequency, spoken familiarity, prerequisites, and milestone priority. Treat HSK as a range/coverage label—not the teaching sequence. Maintain a documented legacy HSK crosswalk for users who only know their old HSK level.

The official HSK material should be treated as a reference until redistribution and trademark terms are reviewed. Unwash should author its own English glosses, compounds, example sentences, milestone mappings, and diagnosis questions. Do not copy a community CSV merely because its repository code has an open-source license; the underlying data can have different rights.

### Product/implementation questions to resolve before their phase

1. **Timezone:** Resolved in [ADR-018](docs/decisions/018-learning-day-timezone.md). Save valid detection on first learning access and defer later edits to Settings.
2. **Curriculum ownership:** Who authors and approves character levels, compounds, milestones, sentences, and pronunciation reviews?
3. **Diagnosis algorithm:** Is there an existing scoring rubric, or is designing/validating placement part of the build?
4. **Traditional track:** Is it a separately curated curriculum at launch, or derived and then manually reviewed from Simplified content?
5. **Data region and age policy:** Where are initial users expected to live, and are users under 13/16 in scope?
6. **Admin needs:** Can curriculum releases be deployed with code initially, or must a non-technical editor publish independently?

None of questions 1–6 blocks milestone planning. Questions 2–4 must become explicit discovery/content milestones before production curriculum is considered complete.

## 19. Readiness for milestone and progression planning

`features.md` and this technical specification are sufficient to create the next project plan. Together they now define:

- The complete v1 user flows and explicit out-of-scope boundaries.
- Character lifecycle and lesson/review state rules.
- Account, placement, daily pacing, milestone, timezone, and checkpoint behavior.
- Web-first/mobile-later architecture and shared package boundaries.
- Core database entities, API procedures, concurrency/idempotency rules, and content versioning.
- Testing, security, observability, delivery, and free-tier capacity expectations.

The remaining open questions do not require delaying the plan. Represent them as early decision/discovery milestones with concrete exit criteria. The milestone plan should separate four parallel workstreams—product/UI, application platform, curriculum/content, and validation/launch—then identify dependencies between them. Do not schedule the full curriculum as one opaque task; plan a small vertical curriculum slice first (enough diagnosis content and characters for one complete HSK range/lesson week), validate the pipeline and learning loop, and only then scale content production.

A milestone is ready for implementation when it has:

1. A user-visible outcome tied to one or more `features.md` sections.
2. Included and excluded scope.
3. Data/API/UI changes identified from this specification.
4. Testable acceptance criteria, including failure/retry states.
5. Curriculum or external-service dependencies called out.
6. A free-tier usage impact where the feature adds storage, API calls, audio, or analytics.

## 20. Deliberately deferred technology

Do not add these in the initial implementation:

- Redis or a general cache layer.
- Background-job platform; current reports and lesson creation can run synchronously. Add one when measured work exceeds request limits or notifications require scheduling.
- Realtime/WebSockets; the product has no collaborative live state.
- Full CMS or admin console.
- Runtime AI-generated curriculum or sentences.
- Offline mutation synchronization.
- Microservices, Kubernetes, or a separate API deployment.
- Cross-platform UI framework whose main goal is sharing every component.

## 21. Reference documentation

- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel terms](https://vercel.com/legal/terms)
- [Clerk React quickstart](https://clerk.com/docs/react/getting-started/quickstart)
- [Clerk Expo quickstart](https://clerk.com/docs/expo/getting-started/quickstart)
- [tRPC client and TanStack Query integration](https://trpc.io/docs/client)
- [Drizzle with PostgreSQL](https://orm.drizzle.team/docs/get-started-postgresql)
- [Supabase pricing and limits](https://supabase.com/pricing)
- [Supabase free-project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Cloudflare R2 S3 compatibility](https://developers.cloudflare.com/r2/get-started/s3/)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Google Cloud TTS Mandarin Pinyin phonemes](https://docs.cloud.google.com/text-to-speech/docs/phonemes)
