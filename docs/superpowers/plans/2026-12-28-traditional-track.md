# Traditional Mandarin Track Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offer the current HSK 1–6 course in Traditional characters, with the same lessons, meanings, pronunciation, recordings and goals.

**Architecture:** A build script converts the published `mandarin-simplified/hsk-1-6-v3` release into `mandarin-traditional/hsk-1-6-v3`. Every card keeps its ID, so readings, recordings and milestones carry over. The app already keeps a separate track per script, so the runtime work is to load less per request, show a Traditional font and words, and offer the track wherever a release is live.

**Tech Stack:** TypeScript, `opencc-js` (build only), Zod, Drizzle, PostgreSQL 17, React, `@fontsource/noto-serif-tc`.

**Spec:** Owner conversation of 2026-12-28: "strictly the same but just traditional", reuse everything possible, keep the free tier.

## Global Constraints

- Simplified releases, hashes and approvals stay byte-identical.
- Script choice stays permanent once learning starts. There is no display toggle.
- Taiwan-style forms with everyday choices where the standard form is rare (濕, 污, 台, 煙). Mainland vocabulary stays.
- `opencc-js` is a development dependency and never ships to the browser or the server.
- No new recordings and no R2 upload. A reading without a clip is marked `no-recording`.
- Publishing to the hosted database, merging and deploying stay with the owner.

## Review Focus

1. A Simplified character that is two Traditional ones (发 → 發/髮) must never show the wrong one in a sentence.
2. Two Simplified characters that become one (着, 著 → 著) must leave one card, not a duplicate.
3. A goal must include every character its closing passage uses after a split.
4. A learner must not see Traditional offered before its release is live.
5. A server that serves both scripts must not keep evicting and refetching lessons.

## Tasks

### Task 1: Convert the release

**Files:** create `apps/api/scripts/curriculum/traditional.ts` (conversion), `traditional-forms.ts` (reviewed decisions), `build-traditional.ts` (writes files); modify `curriculum/levels.json`; test `apps/api/test/traditional.test.ts`.

**Produces:** `toTraditional(text: string): string`, `traditionalFiles(source: CompiledRelease): ReleaseFiles`, `traditionalReleaseVersion`.

- [x] Test `toTraditional`: 头发→頭髮, 皮肤发痒→皮膚發癢, 尽快回复→儘快回覆, 自制酸奶里加上果酱→自製酸奶裡加上果醬, 里加→里加.
- [x] Test the stored release: compiles with nothing pending, equals a fresh conversion, has 13 goals and every source sentence, one 著 card, separate 發 and 髮 cards, and passages covered by their goals.
- [x] Implement, add Traditional levels HSK 4–6, build, and simulate learners. (The full `curriculum:coverage` run was too slow and was replaced by four sampled ranges.)

### Task 2: Everyday words on cards

**Files:** create generated `apps/api/src/common-words-traditional.ts`; modify `common-words.ts`, `teaching-cards.ts`; test `traditional.test.ts`.

- [x] Test that the stored words equal a fresh conversion and that the 車 card lists 汽車, 開車, 火車, 上車.

### Task 3: Offer the track

**Files:** modify `onboarding.ts`, `placement.ts`, `learning-plan.ts`; test `hsk-release.integration.test.ts`.

- [x] Test on PostgreSQL that production offers Simplified only until the Traditional release is live, and that a Traditional learner then completes placement and a first lesson.
- [x] Remove the `local`-only gates. A track is offered when it has a live release.

### Task 4: Load less per request

**Files:** modify `release-snapshot.ts`, `learning-queue.ts`, `context-reading.ts`, `claim-milestone.ts` and callers.

**Produces:** `loadSnapshot` without sentences, `loadSentences(database, releaseId)`.

- [x] Test that a flashcard screen fetches no sentences and that a second request fetches nothing.

### Task 5: Traditional font

**Files:** modify `use-character-fonts.ts`, `primitives.css`, `App.tsx`; test `use-character-fonts.test.tsx`.

- [x] Test that Traditional characters load `Noto Serif TC` and that Simplified learners never load it.

### Task 6: Publishing and records

**Files:** modify `published.ts`, `publish.ts`, `local-preview.ts`, runbook, `features.md`, `specs.md`, `milestone.md`, `README.md`; create `docs/evidence/traditional-hsk-1-6-v3-review.md`.

- [x] `curriculum:publish --track mandarin-traditional` publishes the first release onto a track with none. The default stays Simplified.
- [x] Run `pnpm check` with PostgreSQL enabled.
