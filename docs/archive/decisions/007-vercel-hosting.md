# ADR-007: Host Unwash on Vercel Hobby

- **Status:** Accepted
- **Date:** 2026-12-23
- **Decision owner:** User
- **Required by:** S01B, before S02
- **Affected authority:** `specs.md` Sections 2, 3, 9, 15, 16, 18, and references; `milestone.md` roadmap, S01B, and S02
- **Supersedes:** the Cloudflare hosting choice in [ADR-001](001-worker-routing.md) and `specs.md` Section 18

## Context

Cloudflare Workers Free allows 10 ms of CPU per request. The small S01A diagnostic already exceeds it occasionally ([results](../evidence/s01a/cloudflare-cpu.md)), and lesson features will do more work. No request failed, but Cloudflare can terminate requests that exceed the limit consistently. Removing the limit costs at least $5 a month.

The spec avoided Vercel Hobby because its terms allow only personal or non-commercial use. On 2026-12-23 the user stated that Unwash is not planned to make money and that keeping it free is the goal.

## Decision

Host the static web app and the Hono/tRPC API in one Vercel Hobby project, on one origin, with functions in Cleveland (`cle1`, `us-east-2`), the same AWS region as the database.

Merging to `main` deploys automatically; other branches do not deploy. Keep 1,000 daily learners as the goal, with a budget of 23 API requests each per day.

This changes hosting only. Clerk, Supabase, tRPC, Hono, and the proposed use of Cloudflare R2 for audio stay as they are.

## Options considered

| Option | Advantages | Costs/risks |
| --- | --- | --- |
| Vercel Hobby | $0; no documented per-request CPU limit for Node functions; functions run beside the database | Non-commercial use only; 1 million function requests and 4 CPU-hours a month; exceeding a limit can pause the whole site; runtime logs kept for 1 hour |
| Cloudflare Free | $0; commercial use allowed; 100,000 requests a day | 10 ms CPU per request, already exceeded occasionally |
| Cloudflare Paid | Default CPU limit of 30 seconds; no migration | From $5 a month |

## Consequences

- **Capacity falls.** The spec plans for 1,000 daily learners at 50 API requests each, about 1.5 million requests a month. Hobby includes 1 million. At 50 requests each, that supports about 650 daily learners at the limit, or about 460 at the spec's 70% warning level. Supporting 1,000 at that level requires about 23 requests per learner per day.
- **CPU becomes a monthly budget.** If all 1 million requests were used, 4 CPU-hours would allow an average of 14.4 ms each.
- **The project must stay non-commercial.** Ads, subscriptions, or other income require a new hosting decision first. Whether donations count is not settled here.
- **Overuse affects everyone.** Vercel can pause the project, and it does not resume by itself.
- Vercel may change or remove Hobby projects with or without notice under its terms.

## Validation and acceptance evidence

- Sources checked 2026-12-23: <https://vercel.com/legal/terms>; <https://vercel.com/docs/plans/hobby>; <https://vercel.com/docs/functions/limitations>; <https://vercel.com/docs/functions/usage-and-pricing>; <https://vercel.com/docs/regions>; <https://vercel.com/docs/logs/runtime>
- Acceptance reviewer and date: User, 2026-12-23.
- Runtime result: verified in S01B. Behavior under many simultaneous users is untested.

## Reversal or migration path

Hono runs on both platforms, and platform code stays in the entry file and database adapter. The Cloudflare preview stays available until S01B is Done. Returning to Cloudflare means restoring its entry file and Hyperdrive binding from Git history.

## Follow-ups

- [x] Accept or revise the capacity target.
- [x] Link S01B evidence: [test report](../evidence/s01b/test-report.md).
