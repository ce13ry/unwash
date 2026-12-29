# P5 checkpoint 7: launch content and release checklist

- **Date:** 2026-12-26
- **Candidate:** merged to `main` as `1f3c025` in [PR #18](https://github.com/ce13ry/unwash/pull/18) and deployed on 2026-12-26.
- **Status:** Not ready for Gate E. The hosted checks below are partly complete. The [HSK 1–6 release](hsk-1-6-v1-review.md) went live on 2026-12-27. A new-account test on the live site, device checks and owner decisions remain open.

## Approved scope

The project owner approved these limits on 2026-12-26:

- **Track:** Simplified Mandarin only. Superseded on 2026-12-28, when the owner asked for a [Traditional version of the course](traditional-hsk-1-6-v3-review.md). It appears once its release is published.
- **Learners:** at most 250 daily learners. Nothing in the app enforces this. Control access through Clerk sign-up settings, or review the learner count before inviting more people.

## Launch content

The live release is now [`hsk-1-6-v3`](hsk-1-6-v3-review.md). This section records the original candidate, `mandarin-simplified` / `s04-transit-v1`. Its manifest still has the intent `fixture`.

| Check | Result |
| --- | --- |
| Release validation with approvals required | Passed for both tracks with nothing pending. |
| Match to the S04 approval | The candidate and report hashes equal those in the [S04 record](s04/verification.md) for both tracks. Simplified candidate: `c673fcef…5523`. |
| Delivered audio | All 65 live clips returned 200 as `audio/mpeg` and matched their approved SHA-256. The total is 708,049 bytes. |
| Size | 63 characters: 42 HSK 1, 16 HSK 2 and 5 HSK 3. 27 compounds, 20 sentences and one milestone. |

### Known content gaps

**1. New learners get no reading practice in their first lessons.** The sentences assume 33 supporting characters that a new learner is taught only after the 30 milestone characters. This table applies the app's sentence selector to every lesson of a new learner who has learned nothing else and marks nothing as Already Know.

| Placement range | Lessons before the first sentence, 5 per day | Lessons before the first sentence, 10 per day | Total lessons at 5 / 10 per day |
| --- | --- | --- | --- |
| HSK 1 | 3 | 1 | 9 / 5 |
| HSK 1–2 | 6 | 3 | 12 / 6 |
| HSK 1–3 | 6 | 3 | 13 / 7 |
| HSK 2 | No sentences at all | No sentences at all | 4 / 2 |
| HSK 2–3 | No sentences at all | No sentences at all | 5 / 3 |
| HSK 3 | No sentences at all | No sentences at all | 1 / 1 |

For HSK 1 alone, later lessons get at most one sentence, and one of them still gets none at five per day. The product target is about three per lesson. These lessons use the reading fallback and can still be completed.

**2. The curriculum runs out quickly.** The longest path lasts 13 lessons. A learner placed at HSK 3 only has one lesson.

**3. Supporting characters have thin teaching cards.** 29 of the 63 characters have no compound on their card. All 29 are supporting characters. All 30 milestone characters have at least one.

**Fix drafted:** the [second Simplified draft](transit-v2-review.md) gives every simulated lesson three sentences and has owner approval. The reading selector now also counts characters below the starting level as known, so the live content gives HSK 2 and 3 starters some sentences once this branch deploys. The tables above describe the candidate before that change. The draft also adds the missing example words. Wider curriculum and more milestones can follow a small trial.

**Changes since this candidate, deployed on 2026-12-27:** the target level must now be above the starting level. The original content and the second draft have no milestone for HSK 2–3. The HSK 1–6 release adds choices for every range. Review order, reading selection and milestone awards also changed. The [HSK 1–6 release](hsk-1-6-v1-review.md) is live, and its placement test works outside local. The results below do not cover these changes.

## Automated checks

Run on Windows 11 with Node 24 and a disposable PostgreSQL 17.12 cluster.

| Check | Result |
| --- | --- |
| Repository tests | 190 passed (139 API, 51 web) |
| Tokens, format, lint, typecheck and Vercel build smoke test | Passed |
| Learner browser suite, including the full story at 320 and 1440 px | 16 passed in Chrome and 16 in Edge |
| Onboarding and curriculum browser suites | 9 and 4 passed in Chrome |
| Production dependency audit | No known vulnerabilities |

An earlier browser run split across two simultaneous suites had five failures from timeouts and slow loads. All five passed when rerun with two workers, and the complete runs above used two workers.

## Browser and device matrix

| Environment | Coverage | Status |
| --- | --- | --- |
| Chrome 159, Windows | Full learner suite, axe, keyboard and reflow | Passed |
| Edge 159, Windows | Full learner suite, axe, keyboard and reflow | Passed |
| Firefox, Windows | S03 design primitives only | Integrated flow not tested |
| Safari on macOS and iOS | None | Not tested |
| Chrome on Android | None | Not tested |
| Narrator or NVDA, and VoiceOver | None | Not tested |
| 200% zoom, forced colors, touch and font fallback on the integrated flow | None | Not tested |

## Live site checks

Read-only checks of `https://unwash.vercel.app` on 2026-12-26. The live site ran `main` without the P5 changes at the time.

| Check | Result |
| --- | --- |
| Entry page, deep link and health route | 200 |
| Plain HTTP | Redirects to HTTPS |
| Protected API without a token, or with an invalid one | 401 with `Cache-Control: no-store` |
| Unknown API route | 404 |
| Security headers | Only HSTS. The rest arrive with this candidate. |
| Unsigned Clerk webhook | **500, expected 400.** `CLERK_WEBHOOK_SIGNING_SECRET` is not set, so account deletions cannot finish on the live site. |

After the owner took a backup, applied migrations `0022` and `0023`, merged and redeployed:

- All configured security headers are served, and Chrome reported no blocked resources on the sign-in page at 390 and 1280 px. Lesson audio loads.
- The owner signed in and confirmed their progress is intact.
- With the signing secret set, unsigned and forged webhook requests return 400.
- The owner deleted a throwaway account. Clerk recorded two successful deliveries and none failed. The database showed one fully erased account and none stuck.

The project owner tested the local preview by hand on 2026-12-26 with the [hand-testing guide](../../runbooks/p5-hand-testing.md) and reported that everything passed. The browser and screen reader versions were not recorded. Phones, Safari and the hosted site were outside that test.

## Gate E checklist

**Done locally**

- [x] Account through Sunday report, with the reading fallback noted above
- [x] Cross-user authorization and retry behavior
- [x] Account export and deletion with synthetic accounts
- [x] Backup and restore of a synthetic snapshot
- [x] Retention cleanup and a local capacity report
- [x] Observability code, switched off by default
- [x] Approved content hashes and live audio
- [x] Launch scope and learner limit chosen

**Hosted checks, each needing authorization**

- [x] Apply migrations `0022` and `0023` to the shared database
- [ ] Email and Google sign-in. The owner signed in with their existing account. The method was not recorded.
- [x] Create the Clerk webhook endpoint and set `CLERK_WEBHOOK_SIGNING_SECRET` in Vercel
- [x] Clerk account deletion through the signed webhook
- [ ] Signed webhook retry and the webhook firewall rule
- [x] New security headers
- [ ] A shared-project backup archive restored to an isolated database. The owner took an encrypted backup on 2026-12-26 with 23 tables. It was read back but not restored.
- [ ] Hosted CPU, transfer and storage readings

**Manual checks**

- [ ] The untested rows in the matrix above

**Owner decisions**

- [ ] Clerk: the live site uses development keys, which have strict usage limits. Production keys need a domain the owner controls. User IDs change in the [move](https://clerk.com/docs/guides/development/migrating/clerk-to-clerk), so update `users.clerk_user_id` before anyone signs in to the production instance, or their progress will not appear.
- [x] Content: the [second release](transit-v2-review.md) and the [HSK 1–6 release](hsk-1-6-v1-review.md) are approved and published.
- [ ] The Saturday peak of 25 requests at ten characters per day, against a target of 23
- [ ] Privacy wording, minimum age and learner regions
- [ ] Backup schedule, encrypted storage location and recovery targets
- [ ] Error tracking and analytics: leave off, or approve providers, limits and an alert recipient
- [ ] The operator and daily cadence for retention cleanup

Gate E, the production deployment and the public launch are separate decisions.
