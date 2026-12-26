# Sprint S04 closeout review

- **Sprint** S04 — Curriculum and pronunciation vertical slice
- **Review date** 2026-12-25
- **Result** Accepted and closed. Gate B accepted.
- **Acceptance authority** The project owner approved the content, rights and all 65 recordings, accepted Gate B, ADR-016 and ADR-017, and requested this closeout.
- **Next permitted work** S05 contract pass with a separate instruction. Wider curriculum production needs its own decision.

## Result

S04 delivered one curriculum week for each track, with validation, reproducible reports, a transactional import of immutable releases, and a local review page. Each track has 30 teaching characters, six weekdays, placement samples and Sunday review. The 65 approved recordings are served from R2 at `unwash-audio.ubcguessr.com`. The implementation merged at `5520028`. [PR #12](https://github.com/ce13ry/unwash/pull/12)

## Acceptance and definition of done

| Requirement | Evidence |
| --- | --- |
| Validation and audio requirements (AT-01, AT-02) | Both releases pass the strict check with nothing pending. Tests reject broken references, invalid spans, unapproved audio and altered bytes. |
| Import and publication (AT-03 to AT-05) | Both approved releases were published and safely repeated on disposable PostgreSQL 17.12. Wrong approvals, altered audio, and direct updates or deletes were refused. See the [release rehearsal](../evidence/s04/verification.md#approved-release-rehearsal). |
| Content walkthrough (AT-06) | The owner approved the full week and its publishing rights. An edit and diff made by the owner is not recorded and is listed below. |
| Pronunciation (AT-07) | The owner approved every clip by hash and intended reading, including both readings of 行 and the neutral tones, and confirmed the change from the earlier Audio-CMN voice. |
| Budget and isolation (AT-08) | The offline budget tests pass. The production build excludes the review page and its media. |
| Layout and glyphs (AT-09) | Traditional with Pinyin and with Zhuyin passed in Windows Chrome at 320, 390 and 1440 CSS px and with enlarged fallback text. The owner deferred macOS, iOS and Android until before launch. |
| Live delivery (AT-10) | All 65 live clips matched their approved hashes, with correct type, range and cache behavior. Usage is recorded. See [live R2 delivery](../evidence/s04/verification.md#live-r2-delivery). |
| Gate B and CI (AT-11) | The owner accepted Gate B on 2026-12-25. CI passed on the pull request and again on main with 64 tests and a successful build. [PR CI](https://github.com/ce13ry/unwash/actions/runs/51866814367), [main CI](https://github.com/ce13ry/unwash/actions/runs/51867745264) |
| Critical and high-severity defects | None known in S04 scope. |

## Follow-ups

- Have the owner make one curriculum edit and review its diff before wider production.
- Check layout and font fallback on macOS, iOS and Android before launch.
- Move the audio to a dedicated Unwash domain before a wider launch, and repeat the delivery checks.
- Consider restricting the audio hostname to the clip path. Automated scans caused most of its early read requests.
- Apply migration `0006` to shared Supabase and publish a shared release only with separate authorization. Neither has been done.

## Stop gate

Gate B is passed. Wider curriculum production remains on hold until the project owner authorizes it. S05 has not begun.
