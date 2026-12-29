# Traditional HSK 1–6: agent review

**Status:** Built and approved by the AI agent on 2026-12-28. Not published. No fluent reader has checked it.

- Release: `mandarin-traditional` / `hsk-1-6-v3`, the first on its track
- Source: `mandarin-simplified` / `hsk-1-6-v3`
- Candidate SHA-256: `cd8b47b0258dccd3c8604fbb075e010b909f60ecd985ceedff4bbb2888db2ba1`
- Report SHA-256: `ee4582bd844f6d140f53846863bea39902f0a954ae16b4700a082bb65071d9fd`

## What it is

The same course in Traditional characters: the same 6,798 sentences and passages, 13 goals, meanings, readings and recordings. It has 1,990 character cards instead of 1,940.

- 51 cards are new because one Simplified character is two or more in Traditional, such as 发 (發, 髮) and 干 (乾, 幹, 干).
- 着 and 著 became one card, 著.
- 14 words were added for new cards that had no example.

Characters follow Taiwan forms, with the everyday choice where the standard form is rare: 台, 濕, 污, 煙, 帳, 布. Mainland vocabulary, pronunciation and HSK levels stay, so this is not a Taiwan course.

## Review

- Every use of about 90 ambiguous characters was read in context. That found conversion errors, such as 发痒 as 髮癢 and 回复 as 回復. The corrections are in `traditional-forms.ts`.
- About 15,000 dictionary words in the converted text were compared with CC-CEDICT. That found one more error, 只顾 as 隻顧. The other differences are accepted variants.
- Simulated learners on four level ranges had three reading sentences in every lesson, the same as in Simplified. The full coverage command was stopped after more than 10 minutes and has not been completed for this release.

## Known limits

- 髮 (fà), 幹 (gàn), 捲 (juǎn) and 佛 (fó) have no recording. Four clips would need to be added and uploaded.
- Quotation marks keep the mainland style.
- Text is converted with [OpenCC](https://github.com/BYVoid/OpenCC) dictionaries through `opencc-js` (MIT and Apache-2.0), at build time only.

## Publication

- [ ] Deploy the app. Traditional stays hidden until the release is live.
- [ ] Upload the release file to R2 with the [runbook steps](../../runbooks/s04-curriculum.md#upload-the-release-file). Publishing stops without it.
- [ ] Back up the shared database.
- [ ] Publish with the [publish command](../../runbooks/s04-curriculum.md#publish-the-next-approved-release) and `--track mandarin-traditional`.
- [ ] Sign up with a new account on the live site, choose Traditional and open a lesson.

`--undo` cannot withdraw a track's first release. Once learners start, the track needs to stay available.
