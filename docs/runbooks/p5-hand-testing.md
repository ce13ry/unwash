# Test the release candidate by hand

The local preview runs this branch with real Clerk test sign-in, the approved `transit-v2` content and a database on your PC. It cannot reach the shared database.

## Start it

1. Start Docker Desktop, then run `docker compose up -d` from the repository root.
2. Run `corepack pnpm --filter @unwash/api dev:preview`.
3. Open [http://localhost:5173](http://localhost:5173). Stop the preview with Ctrl+C. Your progress stays in the local database.

To use another PostgreSQL 17 server on `127.0.0.1`, set `PREVIEW_DATABASE_URL` to its `postgres` connection first.

**Use a test email.** The preview and the live site share one Clerk test instance, so deleting an account here also deletes that sign-in on the live site. Sign up with an address like `yourname+clerk_test@example.com` and the code `424242`. [Clerk test emails](https://clerk.com/docs/guides/development/testing/test-emails-and-phones).

The preview follows the real calendar: one lesson a day, Monday to Saturday, in your time zone.

## Try sample reading goals locally

Run `corepack pnpm --filter @unwash/web test:scenarios` and open [the scenario picker](http://127.0.0.1:5197/scenarios). It uses a disposable local database and a fixture sign-in. If your local PostgreSQL 17 server is on a different port, set `TEST_DATABASE_URL` first.

Choose **Try two reading goals** and select Simplified Mandarin. To try the HSK 1 start, mark at least two characters as unfamiliar on the first Chinese placement line. Set HSK 2 as the target, select five characters per day, and put family messages first. Complete Monday's lesson, return Home, and select **Advance preview day** to open Tuesday's lesson. Continue from Tuesday's summary to read the family message. Start a fresh scenario and move transit first to see the other teaching order. The transit reading challenge takes seven lessons at five characters per day, across the first Sunday.

Choose **Try the family meals lesson** to jump to five new HSK 1 cards and read a sample dinner message. Open **Review sample passages and pronunciation** to listen to the five candidate recordings and read the sample texts. The recordings await fluent review. Learner cards play them in preview releases only, which cannot be published. The picker also opens Sunday review, weekly flashcards, and saved reports on any day.

## Try the full HSK character inventory

The scenario picker publishes the stored `hsk-1-6-v3` release into the disposable database and shows **Explore HSK 1–6**. It needs no other files. Set `UNWASH_HSK_RELEASE` to `0` for the smaller reading goals sample.

### Rebuild it from the sources

Set these paths to preview a fresh build instead of the stored release. The first three are required.

```powershell
$env:UNWASH_HSK_INVENTORY = 'C:/path/to/local-hsk-inventory.json'
$env:UNWASH_HSK_DICTIONARY = 'C:/path/to/cedict_1_0_ts_utf-8_mdbg.txt.gz'
$env:UNWASH_HSK_FREQUENCY = 'C:/path/to/jieba-dict.txt'
$env:UNWASH_HSK_SENTENCES = 'C:/path/to/tatoeba'    # optional reading sentences
$env:UNWASH_HSK_AUDIO = 'C:/path/to/audio-cmn'      # optional pronunciation clips
corepack pnpm --filter @unwash/web test:scenarios
```

The owner's copy of the sources behind the HSK 1–6 releases is in `unwash-sources` in their Windows user folder. On 2026-12-27 a rebuild from it matched the published `hsk-1-6-v1` hashes.

To store a new build, run `corepack pnpm --filter @unwash/api curriculum:build-hsk` with all five paths set. It rewrites the release files, copies the clips into `curriculum/media` and prints the hashes to record in `apps/api/scripts/curriculum/published.ts`. `hsk-1-6-v2` is published and cannot change. Once `hsk-1-6-v3` is published too, give the next build a new version, ID and parent before storing it.

Generate the inventory with the [existing syllabus extractor](../../curriculum/README.md). Download the [CC-CEDICT version 1 gzip](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) and the [Jieba frequency list](https://github.com/fxsjy/jieba/blob/master/jieba/dict.txt). CC-CEDICT readings and glosses are adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Jieba frequencies rank example choices during import.

For reading sentences, unpack the [Tatoeba exports](https://tatoeba.org/en/downloads) `cmn_sentences_detailed.tsv` and `user_languages.csv` into one folder. The import keeps sentences by self-declared native speakers under [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/). It pairs a new character with easier ones and favors fillers from the level just below. A lesson then prefers sentences whose fillers are characters at the learner's current level that no finished lesson has shown. Marking one as unknown sends it to learn, so the reading step also finds gaps in the current level.

Audio uses two sets of human recordings, both kept in one folder:

- Wei Gao's voice comes first, as in the approved clips. Extract the single-character files in `audio/shtooka_balm_hsk1` from the [free cultural works archive](https://github.com/trevorld/mandarin_audio_utilities), named like `zhan4_站.flac`. Then run `corepack pnpm --filter @unwash/api curriculum:prepare-wei-gao --from <flac-dir> --to <audio-dir> --ffmpeg <path>`. It writes the clips and their source records under CC BY 2.0 France.
- [Audio-CMN syllables](https://github.com/hugolpz/audio-cmn/tree/3b48e380c5eb5d23c1d3d815d52c182a812c81c8/64k/syllabs) fill the gaps under CC BY-SA 4.0. Copy the `cmn-*.mp3` files into the folder. The set's neutral-tone files are unusable and are skipped.

Choose an estimated reading level from HSK 1–6 or **I don’t know**. Say how well you can read two everyday situations for that level, such as a family text at HSK 1 or a bank announcement at HSK 5. Then mark unfamiliar characters in three excerpts: one mixes in the level below, one centers on your level, and one mixes in the level above. To place at a level, you need to know 80% of its sampled characters. If the first three excerpts leave the neighboring level open, three more from that level follow. The recommended starting level is based on both stages. **I don’t know** starts with HSK 3 situations and uses another pair to narrow the estimate. The placement situations, excerpts, thresholds, and readings were reviewed by the AI agent and have not been calibrated with learners.

## Review the recordings

With the HSK preview running from its sources, including the audio path, open `/listening` or follow the link in the scenario picker. A fluent speaker enters a reviewer alias, chooses a level, plays each recording and approves or rejects it. An approval covers only the characters shown with the clip. Decisions are saved in `curriculum/media/pronunciation/reviews.json`, or the path in `UNWASH_HSK_AUDIO_REVIEWS`. After rejecting clips, reload the page to review any replacement. Restart the preview to update the learner cards. To use the decisions in the release, set `UNWASH_HSK_AUDIO_REVIEWS` to that file and store a new build. Clips without a decision are approved as `ai-agent-file-check-not-listened`.

## Try these

- [ ] Sign up by email, sign out, and sign back in. Try Google with an account that is not used on the live site.
- [ ] Complete setup. Pick HSK 1 to 2 and five characters a day.
- [ ] Finish a lesson. Check the example words, the audio and the three reading sentences.
- [ ] Mark a character as Already Know, and mark one as unknown while reading.
- [ ] Reload partway through a lesson. It should resume in the same section.
- [ ] Change the daily number of characters in Settings and reload.
- [ ] Download your data. Then delete the test account last. The preview receives no Clerk webhook, so the account is blocked but its local data is not erased.
- [ ] Zoom to 200%, then complete a lesson using only the keyboard.
- [ ] Turn on Narrator with Ctrl+Windows+Enter. Listen for focus changes, card reveals, audio buttons and progress.

Record the browser, device and result for each problem.
