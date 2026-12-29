# Sprint S01B Contract — Vercel Hosting Migration

- **Sprint/pass:** S01B contract pass
- **Contract date:** 2026-12-23
- **Status:** Approved by the user on 2026-12-23, with automatic deployments from `main`. Closed on 2026-12-23; see the [closeout review](../reviews/s01a-s01b-closeout.md)
- **Authorities:** `milestone.md`, `specs.md`, [ADR-007](../decisions/007-vercel-hosting.md), and [ADR-008](../decisions/008-vercel-supabase-connection.md)

## Boundary

Run the existing walking skeleton on Vercel Hobby with the same behavior, and finish the S01A checks that still apply. Routes, sign-in, request IDs, error format, and diagnostic pages do not change. The [S01 contract](s01-contract.md) still governs them.

Not included: S02 tables, product UI, launch, a custom domain, Clerk production setup, audio storage, or deletion of any Cloudflare or Neon resource.

## User decisions

1. **Capacity.** Keep 1,000 daily learners as the goal and lower the budget to 23 API requests per learner per day, because Vercel's free allowance is smaller. Saving once per section, as already planned, helps. Practice saves each card, so S02 and later contracts must check the budget.
2. **Deployments.** Merging to `main` deploys automatically. The user expects to use Unwash with a few friends first and introduce it to others only after testing, when changes should be rare.

Consequences of automatic deployment:

- Other branches do not deploy, so unmerged code never receives credentials for the single database.
- CI must pass before a merge. A deployment does not wait for CI on `main`.
- Deployment does not run database migrations. Apply a migration before merging code that needs it, and keep it compatible with the version already running.
- Friends' progress is real user data. The backup, probe-table, and database-role decisions are due before the first friend signs in, not at public launch.

## S01A status

S01A stops before its remaining Cloudflare checks. They transfer as follows:

| S01A test | State | Transfer |
| --- | --- | --- |
| AT-01 migrations, AT-02 transactions | Passed on Supabase | Rerun migrations in CI |
| AT-03 signed-in checks | Passed on Cloudflare | Repeat as AT-04 |
| AT-04 public and invalid-auth routes | Passed on Cloudflare | Repeat as AT-03 |
| AT-05 public data API | Database permissions tested; external request not done | AT-08 |
| AT-06 no Neon | Code done; old preview secret remains | AT-09 |
| AT-07 timing | CPU rule not met | Replaced by AT-05 |
| AT-08 connections | Not completed | AT-06 |
| AT-09 secret scan, AT-10 failures, AT-11 CI | Partly done | AT-10, AT-07, AT-11 |

S01A closes together with S01B. S02 depends on both.

## Target setup

| Item | Contract |
| --- | --- |
| Project | One Vercel Hobby project for web and API, on one origin |
| Build | `pnpm run build` writes `.vercel/output` in Vercel's Build Output API format; the API is bundled into one file |
| Static app | Unknown non-API paths return the web app |
| API | One Node 24 function handles `/api` and `/api/*`; unknown API paths return JSON, never the web app |
| Region | `cle1` |
| Address | The project's `vercel.app` address is the test site until launch |
| Labels | Vercel calls a project's first deployment "production". `APP_ENV` stays `preview`, and Clerk stays on its test instance |
| Local | The API runs on Node at port 8787, so the existing Vite proxy still works |

### Environment values

| Name | Secret | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase transaction pooler string; replaces `HYPERDRIVE` |
| `CLERK_SECRET_KEY` | Yes | Test instance |
| `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` | No | Test instance |
| `CLERK_AUTHORIZED_PARTIES` | No | Exact Vercel address |
| `APP_ENV`, `VITE_APP_ENV` | No | `preview` |
| `ENABLE_EXPERIMENTAL_COREPACK` | No | `1`, so Vercel uses the pinned pnpm version |

- The user enters secrets in the Vercel dashboard, never in chat.
- Missing values fail closed with the variable name and no value.
- `CLERK_JWT_KEY` alone is no longer accepted. The current code allows it, but Clerk rejects requests without a secret key.
- Supabase's root certificate is public and may be committed.

## Expected file changes

| File | Change |
| --- | --- |
| `vercel.json`, `scripts/build-vercel.mjs`, `apps/api/src/vercel.ts` | Build, routing, region, and Node handler |
| `scripts/check-vercel-build.mjs` | Starts the built API and checks routing; runs in every build and in CI |
| `apps/api/src/dev.ts` | Local Node server |
| `apps/api/src/index.ts` | Remove the Worker entry and startup warm-up |
| `apps/api/src/warm-up.ts` and its test | Remove; never committed |
| `apps/api/src/database/client.ts` | Reused pool and verified TLS |
| `apps/api/src/environment.ts`, `app.ts`, tests | Node environment values replace Worker bindings |
| `apps/api/wrangler.jsonc`, Wrangler and Workers packages | Remove |
| `apps/api/drizzle/0002_revoke_data_api_table_access.sql` and its test | Keep; already applied to Supabase |
| CI, environment examples, runbook | New build and setup |
| `specs.md`, `milestone.md`, decision register | Apply accepted ADR-007 and ADR-008; add S01B; make S02 depend on it |

## Acceptance tests

| ID | Action | Required result |
| --- | --- | --- |
| AT-01 | Build the Vercel output, then start the built function outside the repository | It loads and serves `/api/health` |
| AT-02 | Run all checks locally | Format, lint, types, tests, and build pass |
| AT-03 | Request health, missing sign-in, invalid sign-in, `/api`, an unknown API route, and an unknown page | Same responses as S01 |
| AT-04 | Run signed-in identity and database checks on the test site | Both succeed from `cle1` |
| AT-05 | Record five post-idle and five warm signed-in pairs | All succeed; browser time and Vercel duration recorded |
| AT-06 | Send 25 signed-in database checks in sequence, then 10 at once | All succeed; database connections stay within the pool limit and settle |
| AT-07 | Omit `DATABASE_URL`; make the database unreachable; use the wrong certificate | Bounded errors with a request ID and no internal detail |
| AT-08 | Request the probe table through Supabase's Data API with the publishable key | No read or write succeeds; the reason is recorded |
| AT-09 | Search code, packages, and Vercel settings for Neon, Hyperdrive, and Worker bindings | None in use; historical documents and optional lockfile entries excluded |
| AT-10 | Scan build output, logs, evidence, and commits | No password, token, connection string, or personal browser content |
| AT-11 | Run CI | Passes, with database tests run and not skipped |

**Timing rules:** there is no 10 ms limit. If a post-idle database check takes more than 3 seconds in the browser, or the warm median is above 500 ms, investigate and report before closing. Vercel keeps Hobby logs for one hour, so record durations during the test.

## Order of work

1. **Implementation pass:** first prove AT-01, then finish the code and run local checks. No external changes. Vercel's own build tool did not complete on the Windows development computer, so the planned fallback is used: the project bundles the API itself.
2. **Test-site pass, separately authorized:** merge the implementation, then create the project from the GitHub repository with all values entered first. Importing the project deploys `main`.
3. **Verification pass:** remaining tests, with evidence in `docs/evidence/s01b/`.
4. **Closeout pass:** close S01A and S01B, update records, and open a pull request for the user to merge.

**Stop conditions:** return to the user if Hobby cannot use `cle1`, certificate verification fails, or sign-in cannot work on the Vercel address.

**Rollback:** the Cloudflare preview and its secrets stay in place until AT-01 to AT-08 pass. Removing them, and deleting the Neon project, each need separate approval.

## User actions

1. Merge the implementation pull request.
2. Sign in to Vercel, import the repository, and enter the values before the first deployment.
3. Send the Supabase publishable key for AT-08. It is safe to share; never send the secret key.
4. Sign in to the test site for AT-04 to AT-06.

## Before launch

These are outside S01B but affect the $0 goal:

- Clerk's production setup requires a domain the user owns, so launch probably has a yearly domain cost.
- Any plan to earn money needs a new hosting decision first.
- Backups need a decision before friends' progress is stored.

## Next permitted pass

S01B is closed. The next permitted pass is the **S02 contract pass**, when the user authorizes it.
