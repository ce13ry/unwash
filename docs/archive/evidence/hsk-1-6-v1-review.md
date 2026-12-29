# HSK 1–6 release: agent review

**Status:** Published on 2026-12-27 and replaced the same day by [`hsk-1-6-v2`](hsk-1-6-v2-review.md), which keeps this content and adds closing passages. The AI agent reviewed it, as the project owner directed. Nobody has listened to most of the recordings, and no fluent speaker has checked the text. The owner decided on 2026-12-27 that the recordings need no human review. Simplified Mandarin only.

- Release: `mandarin-simplified` / `hsk-1-6-v1`, built on `transit-v2`
- Candidate SHA-256: `05853b7c6e21755282ea223f04432dead96b0ed04a6624d3f1aa2d87f4b178eb`
- Report SHA-256: `c87710ff69b7e0b72e167554770813eb97e1671b016f40348f4264f59c1c96c3`

## What was reviewed

| Content | Review |
| --- | --- |
| 1,940 characters | The meanings of the 1,872 that came from the dictionary were rewritten, and their main readings were checked. |
| Example words | The most common words, about three quarters of those shown, have checked meanings. The rest use CC-CEDICT's meaning after a quick read for wrong, crude or obscure entries. |
| Tatoeba sentences | All were read. Crude, insulting, political, unsafe and ungrammatical lines are listed in `hsk-sentence-review.ts` and left out. |
| Placement, goals and short sentences | Written and reviewed by the agent. The 80% placement threshold has not been calibrated with learners. |

## Recordings

The agent cannot hear audio. It confirmed that each clip is a valid MP3 whose hash, size, syllable and tone label match the release. New clips carry the reviewer `ai-agent-file-check-not-listened`. The 65 clips the owner heard keep that approval. Where one now also serves another character with the same syllable, that use is marked `addedBy`.

Silent readings carry a reason. `neutral-tone` readings have no usable recording in either set. `no-recording` marks the full tones missing from both: 不 (bú), 嗽, 埋, 粘 and 脏, plus the pián of 便宜.

## Rights

- CC-CEDICT words and meanings are adapted under CC BY-SA 4.0. The adapted entries keep that license.
- Tatoeba sentences are used unchanged under CC BY 2.0 France.
- Recordings use the licenses in the [media credits](../../../curriculum/media/README.md).
- Settings shows these credits to learners under **Content credits**.

**Open question:** the release lists every HSK 1–6 character with its level. The syllabus source is recorded as reference-only, with redistribution needing clearance, and this repository is public. The files were committed in PR #19 with the owner's approval. The redistribution question itself remains open.

## Checks

- Validation finds no errors and nothing pending.
- `curriculum:publish` was rehearsed on a disposable database, forward from `s04-transit-v1` through both releases and back.
- An integration test places a production learner at HSK 6 and takes them through a first lesson.
- Loading this release for every request would have sent over 8 MB each time. Placement now fetches about 0.12 MB per answer. Lessons load the release once per server process. Supabase includes 5 GB of transfer a month, or roughly 580 server starts, so watch that meter.

## Publication

Completed on 2026-12-27:

- [x] Deployed the matching app code through [PR #19](https://github.com/ce13ry/unwash/pull/19).
- [x] Uploaded the 862 new clips to R2. All 927 clips in the release load from the public address and match by SHA-256 and size.
- [x] Took an encrypted backup of the shared database.
- [x] Published `transit-v2`, then `hsk-1-6-v1`. The health check returned 200 afterwards.

The remaining live-site test is listed in the [version 2 review](hsk-1-6-v2-review.md#publication).

The release can no longer be edited. Content fixes need a new version and release ID. To go back to `transit-v2`, run the publish command with `--undo`.
