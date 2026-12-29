# P5 capacity and retention evidence

## Local workload

The [rehearsal](../../apps/api/test/capacity.rehearsal.ts) ran 36 synthetic learners against PostgreSQL 17.12 and the actual tRPC handlers in one Node process with a five-connection runtime pool. Half used five new characters per lesson and half used ten. Each completed a Saturday lesson with the browser’s session refreshes, practiced the 30- or 60-card week twice in ten-answer batches, then took Sunday review and reopened the saved report. The Simplified fixture used HSK 1–3 to supply at least 60 reviewed character entries. Learner think time was compressed. The run did not include hosted traffic, Clerk round trips, retries, repeated-difficulty decisions, audio requests, browser static assets or provider metering.

| Concurrent learners | Learners measured | Saturday p95 | Sunday p95 | Saturday + Sunday requests |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 4 | 42 ms | 60 ms | 116 |
| 4 | 8 | 44 ms | 23 ms | 232 |
| 12 | 24 | 72 ms | 55 ms | 696 |

Saturday took 19 API requests at pace five and **25 at pace ten**, above the 23-request daily target. Sunday review and reopening the report took seven. The 12-concurrent run returned about 1.21 MB of JSON across both days and used about 2.86 CPU-seconds in the application process. That CPU measure excludes database work and hosted overhead. Browser response sizes are recorded separately from provider transfer and database egress.

## Storage projection

The 35-day practice model loaded 72,900 rows in batches and measured approximately 261 bytes per indexed attempt, including the new expiry index. The starting database occupied 29.5 MB on the local fixture. The projections below apply the observed row cost to two passes per learner per day, with a deck growing from Monday to Saturday and staying full on Sunday.

| Scenario at 1,000 daily learners | Rows per learner in 35 days | Projected practice detail | Share of 500 MB database allowance |
| --- | ---: | ---: | ---: |
| Five new characters daily | 1,350 | 353 MB | 71% |
| Even split between five and ten | 2,025 | 529 MB | 106% |
| Ten new characters daily | 2,700 | 706 MB | 141% |

These estimates cover practice attempts and their indexes. Accounts, lessons, retained lifecycle history, decisions, receipts, reports, database overhead and extra free space need their own budget. Levels of bloat and real practice frequency remain usage-dependent. Operational events without saved reports also stay in storage under the approved retention rule.

**Capacity decision needed.** The current workload exceeds the database quota at the 1,000-daily-learner target. Before expanding, the owner must select a smaller cap with monitored headroom, approve work to reduce request and storage costs, or approve a paid capacity change. A candidate initial ceiling of 250 daily learners puts the ten-character practice estimate near 177 MB, leaving about 123 MB below the first database warning for other data. The request-per-learner overage still needs an explicit release decision at pace ten.

**Update, 2026-12-28.** Practice detail now lasts only until the learner's week ends on Sunday night, so the 35-day figures above no longer apply. At two passes a day, the weekly peak is 280 rows per learner at five characters a day and 560 at ten. A new rehearsal measured about 275 bytes per row. At ten characters a day, that is about 39 MB for 250 daily learners and 154 MB for 1,000. Rows of learners who stop practicing stay until the operator pass runs. The 250-learner cap has not changed. Raising it needs a fresh look at the other tables, Supabase egress and the request budget.

Lesson content now comes from R2 instead of Supabase, which removes the largest use of egress ([ADR-020](../decisions/020-release-content-on-r2.md)).

**Processing time, 2026-12-29.** The figures above used the small transit release. With `hsk-1-6-v3`, most lesson requests checked all of the release content again. Each server process now checks a release once ([release-content.ts](../../apps/api/src/release-content.ts)). In a local run of eight learners, each with a Saturday lesson, two Already Know presses and two practice passes, application CPU fell from about 760 ms to 184 ms per learner. This leaves out process startup, the first check, Clerk and hosted overhead. Vercel Hobby includes 4 CPU-hours a month, shared by every project in the account.

## Provider usage checklist

The project owner is accountable for quota review and assigns the authorized database operator for daily cleanup. Review trends monthly and before each increase in access. Configure a 60% warning and 80% escalation where supported. At sustained 70%, hold expansion and review usage. Configure provider controls in the authorized hosted pass.

| Meter | Allowance checked | What to verify before expansion |
| --- | --- | --- |
| Vercel Hobby invocations and CDN requests | 1 million each per month | Watch both meters. A 25-request day repeated by 1,000 learners for 30 days is 750,000 app invocations before other traffic. [Vercel Hobby](https://vercel.com/docs/plans/hobby) |
| Vercel active CPU and memory | 4 CPU-hours and 360 GB-hours per month | Verify hosted CPU, memory and transfer during the authorized trial. [Vercel Hobby](https://vercel.com/docs/plans/hobby) |
| Supabase database and egress | 500 MB and 5 GB included egress | Set database review points at 300, 350 and 400 MB. Track relation growth and actual provider egress separately. [Supabase pricing](https://supabase.com/pricing), [database size](https://supabase.com/docs/guides/platform/database-size) |
| Clerk retained users | 50,000 per application | Retain the internal ceiling below 30,000 monthly retained users. [Clerk pricing](https://clerk.com/pricing) |
| R2 Standard | 10 GB-month, 1 million Class A and 10 million Class B operations | At the planning target, 900,000 monthly audio plays precede cache and range adjustments. Track account-wide reads, storage and shared-bucket usage. [R2 pricing](https://developers.cloudflare.com/r2/pricing/) |
| PostHog Product Analytics | 1 million events per month | Check the next checkpoint’s configured cap against the 300,000-event planning estimate. [PostHog pricing](https://posthog.com/product-analytics/pricing) |
| Sentry Developer | 5,000 errors per month | Verify the actual project’s error and span caps before enabling collection. [Sentry pricing](https://sentry.io/pricing/) |

## Cleanup

The [operator pass](../../apps/api/scripts/retention.ts) prunes expired receipts and practice detail from before each learner's current week. It also removes only the approved 90-day operational event kinds when a saved report covers the completed lesson. The PostgreSQL regression verifies a 1,000-row limit, progress around a locked row, safe reruns, and preservation of recent practice, live receipts, saved reports, and durable or unsnapshotted events. It covers cleanup independently of whether a learner ever opens practice again. [Maintenance runbook](../runbooks/s02-database.md#retention-maintenance).

With the 72,900-row history loaded, the rehearsal cleared 2,160 additional expired attempts in batches of 1,000, 1,000, and 160. The local cleanup and verification took 125 ms. The run recorded an empty eligible practice backlog afterward. This is a synthetic measurement on native PostgreSQL.
