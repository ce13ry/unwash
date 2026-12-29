# S04 implementation verification

- **Date** 2026-12-24
- **Scope** Local curriculum, pronunciation review and disposable PostgreSQL publication rehearsal
- **Status** Content and foundation sign-offs recorded. All 65 clips are approved and verified on live R2, and the approved release import is rehearsed. The project owner accepted Gate B and CI passed. See the [S04 closeout](../../reviews/s04-closeout.md).

Open the [local curriculum review page](http://127.0.0.1:5184/s04-fixture.html). Follow the startup command in the [authoring guide](../../../../curriculum/README.md) if the server has stopped. Use **All recordings** to listen to each of the 65 selected recordings, including supporting characters. The [review runbook](../../../runbooks/s04-curriculum.md) describes the sign-offs and the operator rehearsal.

## Content and release evidence

| Check                               | Local evidence                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixture and negative validation     | Both tracks validated with 30 teaching characters and 33 supporting characters, 65 readings, 27 compounds, 20 sentences, five placement samples and two crosswalk entries. Zod and domain tests cover duplicate IDs, wrong track and reading references, cyclic prerequisites, punctuation and Unicode spans, unsupported pronunciation and mismatched audio bytes.                                                             |
| Coverage and rights                 | Each character records its HSK reading-list level and locator. The project owner accepted the week's original text, teaching sequence and rights for repository and app use. The two crosswalk samples remain provisional or unmapped. [HSK reading-list extracts](https://www.confuciobarcelona.cat/es/examenes/cambios-hsk).                                                                                                  |
| Pronunciation candidates            | Both release manifests reference the same 65 distinct, content-hashed MP3s, totaling 708,049 bytes. Wei Gao covers 54 exact readings under CC BY 2.0 France, including all five Monday characters and both tracks’ 上. The other 11 use Audio-CMN under CC BY-SA 4.0. The strict command verified the bytes and found only pending audio decisions. The project owner has since approved all 65 clips, and the strict check passes for both tracks with nothing pending. [Recording credits](../../../../curriculum/media/README.md).                   |
| Atomicity and historical references | PostgreSQL 17.12 exercised an injected activation failure, no leaked additions, concurrent exact retry, conflicting review metadata, immutable release rows, runtime restrictions, pointer rollback, and selection by stored historical release ID. The S02 migration tests also verified schema parity and legacy history. [Publication integration tests](../../../../apps/api/test/curriculum-publication.integration.test.ts). |
| Synthesis boundary                  | The original provider-independent budget tests pass. The implemented path uses existing speech recordings and ships local review assets separately from production.                                                                                                                                                                                                                                                             |
| Reproducible report                 | The validator emits stable machine and human reports. The diff test checks nonsemantic reordering, parent binding and field-level edits.                                                                                                                                                                                                                                                                                        |

| Track       | Candidate SHA-256                                                  | Report SHA-256                                                     |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Simplified  | `c673fcefb69448e8df8dd2360c22f43bc57408c67a750335d80a0d9d65175523` | `188506e562ab9ef8bc6cf55e7dd44a9c9b1cab1d98a90408ce7cf07f4a0747d9` |
| Traditional | `dc31623888eb25e539658f873a1f79cf6ceedf9f5ee0f54f6814595b73794de9` | `b54b0161956607d1ba8ec5c1a8ce841fbcff17556e308eb7f632373581388300` |

## Browser and delivery evidence

Windows Chrome decoded all 65 final MP3s. The preferred-source pass checked the exact script, numbered reading, source hash and embedded speaker credit for each selected Wei Gao file. Encoding preserved the original timing and used light background reduction on 34 recordings. These checks support the listening review.

Four S04 browser tests passed in Windows Chrome 159.0.8154.113. Traditional/Pinyin and Traditional/Zhuyin fit 320, 390 and 1440 CSS px and passed the configured axe checks. Windows fallback was exercised with WOFF2 requests blocked and the root font size set to 200%. The check exercises enlarged text in Chromium. Native text-only zoom and fallback on other platforms remain owner-review items. The browser also exercised both notation modes independently of the script, keyboard-initiated audio, HTTP range playback, missing media, placement selection, and both Sunday states.

- [Traditional with Pinyin at 320px](traditional-pinyin-320.png)
- [Traditional with Zhuyin at 320px](traditional-zhuyin-320.png)
- [Traditional with Zhuyin and enlarged fallback text](traditional-zhuyin-fallback-200.png)

The browser tests measured active font responses against the 150 KiB budget. Checked-in source sizes total 67,432 bytes for Simplified/Pinyin, 76,628 for Traditional/Pinyin and 83,956 for Traditional/Zhuyin. The build omits the local review page and its MP3 and WOFF2 assets. [Font sources and regeneration](../../../../apps/web/src/fixtures/s04/fonts/README.md).

The broader estimate used Python `Random(20261224).sample` on each pinned face's ascending cmap within U+4E00–U+9FFF. FontTools 4.61.1 preserved the same name records and encoded WOFF2 in memory. A 371-glyph sample took 267,120 bytes in SC and 267,136 in TC. A 1,000-glyph sample took 668,164 bytes in SC and 667,480 in TC. These are random Han samples. Actual release inventories will have their own transfer sizes. Keep a small separate notation face and load bounded Han subsets as needed if later measured inventories exceed the cold-transfer budget. Confirm the larger release's actual subset and cache behavior before broad rollout.

The local media rehearsal confirms MIME, range retrieval and user-initiated playback. At 1,000 daily learners, 30 plays per learner per day yields 900,000 plays per 30 days before cache and range adjustments. The live probe below records the observed cache behavior. [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## Live R2 delivery

The project owner authorized connecting `unwash-audio.ubcguessr.com` to the `unwash-audio` Standard bucket (Western North America), then approved 车／車 (chē) for both tracks and public playback. The approval was recorded at 2026-12-24T22:55:46Z under `project-owner`, for reading `han-8eca-primary` and SHA-256 `df08b447c5aabd065570a0f84266b9701d2f27000fc2482c78228344e06aa5f6`. It was uploaded and verified first. The project owner then approved the remaining 64 clips for both tracks and public playback, recorded at 2026-12-24T22:58:02Z against each hash and its intended readings, and those were uploaded. These results were observed from one location (Cloudflare YVR) on 2026-12-24.

| Check | Observed result |
| --- | --- |
| Object key and parity | All 65 clips are stored at `pronunciation/sha256/<hash>.mp3`. Two HTTPS downloads of each matched the approved SHA-256, local bytes, MIME type and cache header. The total is 708,049 bytes. chē was also read directly from R2 and matched. |
| HTTPS | Served with a Google Trust Services certificate valid to 2027-02-22. For a few minutes after connection the edge served an expired wildcard certificate, which cleared without a settings change. Minimum TLS is set to 1.2. |
| MIME and headers | `audio/mpeg`, `Accept-Ranges: bytes`, an ETag, and `Cache-Control: public, max-age=31536000, immutable`. |
| Range requests | A 200-byte range returned 206 with matching bytes for all 65 clips. For chē, prefix, open-ended and suffix ranges also matched, and an out-of-bounds range returned 416. |
| Cache | The first HTTPS GET of chē was a MISS and later full, range and conditional requests were HITs. In the full pass, the first request was a MISS for the 64 new clips and a HIT for chē. The second and range requests were HITs for all 65. A matching `If-None-Match` returned 304. |
| Playback | Chrome 159.0.8154.113 made no request to the media host before activation. Mouse and keyboard activation of the review page's play control each played the clip to the end, using one 206 cache HIT. The test redirected the page's local audio request to the live URL. Live playback was exercised with chē only. |
| Missing clip | An unknown key returned 404 with `Cache-Control: max-age=14400`. Upload and verify a clip before anything references its URL. |

Still to observe or decide:

- Plain HTTP returned the clip with 200 instead of redirecting. Clients must use HTTPS URLs. Enforcing a redirect is a domain setting shared with another app, so it was left unchanged.
- R2 usage read on 2026-12-25 for December: 712.99 kB stored, 68 Class A operations and about 1,910 Class B operations. The 65 uploads account for most of Class A. Only 68 object reads of this bucket succeeded. Another 1,833 were 404s, and the sampled paths were automated scans for files such as `.env` and `.git/config`. The bucket holds only the 65 approved public clips.
- The R2 free allowance is shared with another bucket in the account, which sees similar scans. About 1,900 reads a day would be roughly 57,000 a month, or 0.6% of the 10 million Class B allowance. A rule limiting this hostname to the `pronunciation/sha256/` path could reduce it later. The cache hit rate under real traffic is unknown.

## Approved release rehearsal

On 2026-12-24 the operator CLI ran against a new marked loopback database on PostgreSQL 17.12, using the real manifests, the local audio bytes and an approval record under `project-owner` bound to the hashes in the table above. All seven migrations were applied to that database only.

- An approval with the wrong report hash and a media copy with one altered byte were each refused.
- Both tracks published and activated with 65 approved clips each. Repeating each import returned the original receipt with `replay: true`.
- Direct update and delete of the published releases were refused as immutable.

No shared database was changed, and no shared release was published or activated.

## Owner decisions and remaining evidence

- The project owner passed review item 2, covering the full week's text and permission to publish the original curriculum contributions in the repository and app.
- The project owner passed review item 3 as an owner decision on the foundation. The implementation record has Windows browser evidence. Live R2 delivery and the release rehearsal now have observed results.
- The project owner approved all 65 clips by hash and intended reading, including both readings of 行 and the neutral-tone examples.
- **AT-07** On 2026-12-25 the project owner confirmed choosing Wei Gao's recordings over the earlier Audio-CMN voice after the [listening comparison](../../../../apps/web/src/fixtures/s04/audio-comparison/README.md). This is the replacement trail.
- **AT-09** On 2026-12-25 the project owner deferred the macOS, iOS and Android layout and font fallback checks until before launch. Only Windows Chrome has been observed.
- **AT-10** Request and storage counts are recorded above.

- **AT-11** On 2026-12-25 the project owner accepted Gate B, ADR-016 and ADR-017. Wider curriculum production is not authorized yet and needs a separate decision.

CI passed on [PR #12](https://github.com/ce13ry/unwash/pull/12) and again after merge to main. [PR CI](https://github.com/ce13ry/unwash/actions/runs/51866814367), [main CI](https://github.com/ce13ry/unwash/actions/runs/51867745264)
