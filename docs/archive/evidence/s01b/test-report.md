# S01B Vercel Test Report

**Result:** The walking skeleton runs on Vercel with Supabase. All recorded signed-in requests succeeded. One concurrency check ran only against a test database; the user accepted this.

- **Site:** `https://unwash.vercel.app`, deployed from `main`
- **Date:** 2026-12-23 (Pacific)
- **Tested by:** the user (signed-in checks) and Claude Code (other checks)

| ID | Result | Evidence |
| --- | --- | --- |
| AT-01 built function starts | Pass | Runs in every build; passed locally, in CI on Linux, and in Vercel's build |
| AT-02 local checks | Pass | Format, lint, types, 29 API tests, 7 web tests, and build |
| AT-03 public and invalid-auth routes | Pass | Health 200; missing and invalid sign-in 401; `/api` and an unknown API route 404 JSON; `/apiary` returns the web app |
| AT-04 signed-in checks | Pass | Identity and database verified; response headers show `cle1` |
| AT-05 timing | Pass, with limits below | Five post-idle and five warm pairs, all successful |
| AT-06 connections | Sequential: pass. Concurrent: accepted on a test database | 36 consecutive pairs in 15 seconds, all 200; one idle application connection remained afterward |
| AT-07 failures | Pass locally | A missing setting and an unreachable database return bounded errors; the driver refuses an untrusted certificate |
| AT-08 public data API | Pass | See below |
| AT-09 old providers | Pass for the application | No Neon, Hyperdrive, or Worker binding in code or packages. The unused Cloudflare preview still holds its old secret until cleanup is approved |
| AT-10 secret scan | Pass | No secret in website files, the build, or committed files |
| AT-11 CI | Pass | Pull request 4 and `main`; database tests ran and were not skipped |

## Timing

The user reported these browser times:

| Check | After 6 idle minutes | Immediately after |
| --- | --- | --- |
| Identity | Several hundred ms, up to about 1 second | About 100 ms |
| Database | About 100 ms | About 100 ms |

[Vercel's request log](vercel-requests.csv) covers four of the five post-idle rounds and the 36 consecutive pairs. The browser sends the database request after the identity response, so the time between the two approximates the identity check: 219 to 912 ms after idle, and a median of 105 ms (maximum 160 ms) in the consecutive run.

The identity check runs first, so it includes any function start-up. Both limits were met: post-idle database checks under 3 seconds and a warm median under 500 ms.

**Limits:** individual browser times were not recorded for every sample, and Vercel's exported log does not include duration. The first post-idle round appears only in a dashboard screenshot. The dashboard also showed failed requests at about 20:24, before the recorded rounds; their cause was not confirmed. The site address and its allowed-origin setting were changed around that time.

## Public data API

Using the project's publishable key, attempts to read, insert, update, and delete rows in `s01_transaction_probe` all returned 503 (`PGRST002`). The table held zero rows before and after. This response is consistent with the Data API being off, as the user configured it, but it can have other causes.

The database gives independent protection: `anon` and `authenticated` have no select, insert, update, or delete permission on the table.

## Concurrency

The contract asks for 10 simultaneous database checks on the site. An integration test runs 20 simultaneous checks through the same pool code and stays within its five-connection limit. It uses a test Postgres server, so it does not prove behavior through Supabase's pooler or across several Vercel instances.
