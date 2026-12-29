# Curriculum authoring

S04's review fixture covers both tracks. Each has 30 HSK-verified teaching characters, a six-day walkthrough and Sunday review, five placement samples, two legacy crosswalk entries, and openly licensed candidate recordings. The app's placement rubric belongs to S07.

Use verified HSK scope and milestone relevance to select teaching characters. Choose familiar compounds for the intended readings. End-of-lesson sentences can draw on any everyday situation that naturally uses today's characters and characters the learner can already read.

## Open the local review page

```powershell
$env:VITE_APP_ENV = 'local'
$env:VITE_CLERK_PUBLISHABLE_KEY = 'pk_test_fixture_placeholder'
corepack pnpm --filter @unwash/web dev --host 127.0.0.1 --port 5184
```

Open [the curriculum review page](http://127.0.0.1:5184/s04-fixture.html). Use the track, pronunciation and section selectors. Play each clip before recording its verdict. [Review and rehearsal runbook](../docs/runbooks/s04-curriculum.md), [recording credits](media/README.md).

## Edit and review a release

1. Open `releases/<track>/<version>/` and edit the JSON for the item as well as any affected references. Keep the same ID when correcting an item. For a new version, assign a new release UUIDv7 and record its same-track parent UUID and snapshot hash. Keep the track and level registries stable for existing versions.
2. Keep numbered Pinyin in lowercase with a digit per syllable. Use spaces between syllables, `ü` for sounds such as `lü3`, and `5` for neutral tone. Display Pinyin uses tone marks and syllable spaces. Display Zhuyin uses syllable spaces with any neutral dot before its syllable. Define a reviewed per-position tone override if a compound differs from the citation reading. Sentence offsets count Unicode code points starting at zero, including punctuation.
3. Record original authorship and permissions in `sources.json`. Keep source locators and HSK coverage distinct from Unwash's teaching rank. Preserve the unresolved status until the source edition and each item-level claim are reviewed. Use public aliases and opaque references to private permission documents.
4. Run the local dry-run when editing. A first release compares to an empty baseline. For a successor, pass `--parent <version>` to select the declared parent directory. Add `--json` for before/after fields, counts, pending items and hashes in a reproducible report. The default prints a human-readable report. A domain error returns a failed exit code.

```powershell
corepack pnpm --filter @unwash/api curriculum:check mandarin-simplified s04-transit-v1
corepack pnpm --filter @unwash/api curriculum:check mandarin-traditional s04-transit-v1 --json
corepack pnpm --filter @unwash/api curriculum:check schema sentences.json
```

Run `corepack pnpm --filter @unwash/api curriculum:coverage <track> <version>` to simulate new learners across level ranges, paces and Already Know choices. It fails when any lesson has fewer than three reading sentences. Pass `--minimum` to change that number.

For a Simplified Mandarin release, run `corepack pnpm --filter @unwash/api curriculum:hsk-gaps <version>` to track progress against the November 2025 HSK 3.0 reading lists through HSK 6. For an exact character comparison, use the [pinned syllabus edition](hsk-3-reading-edition.json). Run `python curriculum/extract-hsk-reading.py <official-pdf> <local-json>` with `pypdf` installed, then pass the local file to `curriculum:hsk-gaps` with `--reference <local-json> --json`. Keep the extracted inventory outside the repository.

Preview releases use `intent: "preview"` and run through the [local scenario picker](../docs/runbooks/p5-hand-testing.md#try-sample-reading-goals-locally). The publication command rejects these releases. Record fluent review for draft readings, pronunciation clips and original passages before preparing a publishable successor.

The `hsk-1-6` releases combine the syllabus inventory, CC-CEDICT, Tatoeba sentences and two sets of recordings. Their files are generated, one record per line. Change the `hsk-*.ts` scripts and rebuild instead of editing the JSON. Version 2 adds a closing passage to every milestone. Version 3 gives each milestone more characters and orders every level by how often a character is used. See the [first](../docs/archive/evidence/hsk-1-6-v1-review.md), [second](../docs/archive/evidence/hsk-1-6-v2-review.md) and [third](../docs/archive/evidence/hsk-1-6-v3-review.md) review records, [how to rebuild the current version](../docs/runbooks/p5-hand-testing.md#try-the-full-hsk-character-inventory) and [how to review the recordings](../docs/runbooks/p5-hand-testing.md#review-the-recordings).

The Traditional `hsk-1-6-v3` release is converted from the Simplified one. Run `corepack pnpm --filter @unwash/api curriculum:build-traditional` to rebuild it, and record any correction in `traditional-forms.ts` instead of editing the JSON. A character that splits in a new way stops the build until it has a reviewed card. See the [review record](../docs/archive/evidence/traditional-hsk-1-6-v3-review.md).

The structural schema is generated from Zod on demand. The curriculum validator handles reference, span, notation and permission checks across files. Pass `--media-dir ../../curriculum/media` to verify the local files by size and SHA-256. `--require-approvals` requires completed rights, coverage and listening reviews. The command reads local files and emits a report. The project owner approved original content and rights for both tracks. They also approved all 65 final audio clips for both tracks and public playback.

The provider-independent budget module remains available for separately approved synthesis. The licensed recording workflow uses existing human recordings and runs without a synthesis provider account.
