# S01 Verification Report

- Verification date: 2026-12-23
- Scope: S01 verification continuation only
- Status: AT-01 through AT-10 have recorded passing results, with AT-09 passed
  under the decision below. Closeout is in `../../reviews/s01-closeout.md`
- Runtime: Node.js 24.19.0, pnpm 12.30.1, Wrangler 4.177.0
- Preview version: `3abddd82-3d7d-41db-9b9a-b43b6b514f7b`

## Commands and outcomes

| Check | Outcome |
| --- | --- |
| Secret-file structure and Git ignore rules | Passed; values were never printed. |
| `corepack pnpm check` | Passed: format, lint, typecheck, 19 tests, web build, and Worker dry-run build; the one live database test was intentionally skipped without `DATABASE_URL`. |
| Live API tests with `DATABASE_URL` | Passed previously in this verification pass: 13/13, including the Neon transaction probe. |
| Fixture cleanup query | Passed: zero S01 fixture rows remained. |
| Preview build and deploy | Passed; web assets were built with `VITE_APP_ENV=preview` and deployed only to `unwash-s01-preview`. |
| Preview health | Passed: HTTPS `200`, exact JSON body, valid UUIDv4 response header. |
| Preview routing/error samples | Passed: missing auth `401`, unmatched API path `404` JSON, and bounded malformed unauthenticated response. |
| Preview narrow/desktop browser checks | Passed; exact 320 CSS px measurement reported no horizontal overflow, and desktop remained contained. |
| Clerk browser session | Passed; the signed-in preview-only harness obtained fresh session tokens without rendering or retaining them. |
| Authenticated identity/database checks | Passed for every counted run: ten `auth.me` and ten `diagnostic.database` invocations returned `200`/`ok`. |
| Five cold + five warm observations | Passed for the authenticated database-access route; individual browser, Worker wall, and Worker CPU values are recorded. |
| Exact build-artifact secret scan | Passed across eight generated files: zero matches for the configured Clerk secret and Neon URL. |
| Sanitized preview logs | Passed; bounded success/failure evidence retained, temporary header-bearing JSON trace deleted. |

The ordinary clean check intentionally did not inject `DATABASE_URL`, so its API
summary shows 12 passed and one skipped integration test. The separately
authorized live API run injected the development URL from `.dev.vars` and
passed all 13 tests.

## Acceptance-test status

| ID | Status | Evidence |
| --- | --- | --- |
| AT-01 | Passed | Preview screenshots at desktop and exact 320 x 800 CSS px are in `browser/`; the narrow document measured `innerWidth=320` and `scrollWidth=320`. |
| AT-02 | Passed | Deployed `/api/health` returned `200`, exact JSON, and a valid canonical request ID without a database call. |
| AT-03 | Passed | Unit fixtures passed and the deployed missing-credential request returned the bounded `UNAUTHORIZED` envelope. |
| AT-04 | Passed | A browser-originated Clerk session passed `auth.me` while the harness sent untrusted `x-user-id` noise. The response passed the verified-subject schema check; no subject or token was retained in evidence. |
| AT-05 | Passed | The live Neon write/read/deliberate-failure test passed and cleanup found zero fixture rows. |
| AT-06 | Passed | Unit regressions and deployed `/api/nope` prove API paths return JSON with canonical IDs rather than SPA HTML. |
| AT-07 | Passed | Exact configured secrets are absent from build/evidence, and retained preview logs contain no auth header, cookie, token fragment, database URL, or stack trace. |
| AT-08 | Passed | On an evidence-only branch, CI failed separately for a TypeScript error and a failing unit assertion, and passed on the baseline and after each restore. The PR was closed unmerged; see `ci-failure-recovery.md`. |
| AT-09 | Passed under accepted decision | Five post-idle and five warm authenticated samples are recorded with individual values and medians. By user decision on 2026-12-23, the controlled integration test is sufficient transaction proof and the deployed diagnostic stays read-only. See the decision and limits below. |
| AT-10 | Passed | Environment tests fail closed by binding name; exact server secrets are absent from browser/Worker build output; preview bindings worked at runtime. |

## Keyboard check

On 2026-12-23 the user tested the preview sign-in page and harness by keyboard
and reported that it works. No recording was kept. After sign-in and sign-out
the browser went to the home page instead of back to the harness.

## AT-09 decision

Accepted by the user on 2026-12-23: the controlled integration-test transaction
is sufficient proof for AT-09. The deployed `diagnostic.database` route remains
a read-only `select 1`, and no deployed transaction route will be added.

Limits of this evidence:

- The write/read/rollback transaction has not run inside the deployed Worker.
  Cold and warm timings describe the read-only query, not a transaction.
- `database_ms` is the browser-observed route time, not a database-only timer.
- Public health has one deployed sample, not a cold/warm pair. That route does
  not query the database.

The user later extended this decision to Gate A; see `gate-a-review.md`.

## Preview observation summary

Cold/warm labels refer to the Neon compute path. Each cold sample followed more
than five minutes without a database request; each warm sample immediately
followed its cold pair. Public health/screenshot requests during an idle window
did not query the database.

| Metric | Cold median (n=5) | Warm median (n=5) |
| --- | ---: | ---: |
| Identity browser wall | 207.6 ms | 36.5 ms |
| Identity Worker wall | 60 ms | 2 ms |
| Identity Worker CPU | 5 ms | 2 ms |
| Database-route browser wall | 751.6 ms | 94.9 ms |
| Database-route Worker wall | 708 ms | 50 ms |
| Database-route Worker CPU | 3 ms | 3 ms |

The browser database-route duration is end-to-end for that protected fetch; it
is not presented as a DB-only server timer. Raw rows are in
`runtime-observations.csv`, and sanitization details are in
`sanitized-preview-logs.md`.

## Evidence index

- Deployment and resolved blocker: `preview-blocker.md`
- Browser captures and metadata: `browser/README.md`
- Sanitized deployed API responses: `api-samples/preview-samples.md`
- Transaction and deployed access results: `database-probe.md`
- Individual runtime rows: `runtime-observations.csv`
- Sanitized log method and medians: `sanitized-preview-logs.md`
- Build/log secret scan: `secret-scan.md`
- CI failure and recovery runs: `ci-failure-recovery.md`
- Provider comparison: `provider-comparison.md`
- Gate A review: `gate-a-review.md`

## Remaining verification work

- No acceptance test is pending.
- Supabase verification belongs to S01A, and the retry test to S02.
