# Product direction

Someone who can carry on a conversation in Mandarin should be able to spend 10–15 minutes with Unwash and gradually read the Chinese they already hear around them. Think of reading a family message, ordering from a menu, finding the right station exit, or navigating a phone setting. Those outcomes guide the teaching order. HSK 3.0 defines the character coverage we can measure.

## Where the app is today

| Area | What exists | Gap to the envisioned product |
| --- | --- | --- |
| Placement and planning | Reading self-estimate, edge sentences with unknown-character selection, a level range and 5–10 characters per lesson | The hosted release stops at HSK 3. A local preview diagnoses HSK 1–6 with situations and sentences for each level. Its content and 80% threshold need fluent review and calibration. |
| Real-world milestones | Range eligibility, ranking, progress, and an achievement challenge | The hosted content has one transit milestone. The local HSK 1–6 preview has choices in every range, but most measure characters only. Add reviewed reading tasks to them. |
| Character and reading content | The documented hosted release has 63 Simplified characters across HSK 1–3. The approved local `transit-v2` uses those same characters, adds example words for every card, and passes the existing reading coverage simulation. | A local preview covers all 1,940 HSK 1–6 characters with example words, about 2,900 open-licensed sentences, and recordings for all but five characters. None of it can be published until a fluent speaker reviews it. Rehearse and publish `transit-v2` separately when authorized. |
| Daily learning | Monday–Saturday lessons, two-day warmup, teaching cards and Already Know replacement, rotating three-pass review, and in-context reading with unknown-character feedback | Keep the flow. Test whether it stays useful and fits the 10–15 minute goal across a longer curriculum, particularly on a phone. |
| Practice and progress | This Week’s Flashcards, All Flashcards and manual correction, Sunday review and saved reports, Home progress and monthly activity history | Keep the weekly model. Validate the experience over several weeks as content and milestone choices expand. |
| Script and launch | Both scripts have local curriculum fixtures. The approved hosted trial is Simplified Mandarin only. | Traditional Mandarin is a later expansion of content and review. The hosted release checklist tracks device, accessibility, and operational readiness. |

Sources: [Feature behavior](../features.md), [level registry](../curriculum/levels.json), [second release review](evidence/transit-v2-review.md), and [hosted release checklist](evidence/p5-release-checklist.md).

## Build toward the full reading experience

Start with a slice that makes the app's promise tangible. For example, use the existing transit material and add a second reviewed goal such as menus or family messages, with an overlapping eligible range. Walk through placement, rank the two goals in both orders, and check that the learner sees a different teaching priority and reaches a real reading task. Include a phone-width check and a weekly practice walkthrough. Use original passages that sound like something a fluent speaker would actually read.

Expand Simplified Mandarin toward HSK 1–6 in usable releases. Measure coverage against a specific reviewed HSK 3.0 edition. Track the required unique characters at each level, their reviewed readings and audio, spoken examples, placement coverage, and milestone texts. Make a level available when a learner can start there, get a meaningful plan, and keep reading through the available content. Use the existing coverage simulator and review naturalness with a fluent reader. Keep progress and historical lessons intact when releasing new material, and inspect locked targets when planning a path for existing learners into newly added levels.

Use learner feedback to choose which reading goals to add next. Menus, family messages, phone UI, school, work, and news are examples from the original vision. A small trial can use a smaller curriculum while the supported range is clearly communicated.

## Keep the product recognizable

Preserve the existing weekly practice cadence, lesson mechanics, and calm interface. The original pitch gives the direction for real-world reading. Use current behavior for details where the pitch differs. The reading web app comes first. Native apps, Japanese, handwriting, and gamification are outside this build direction.
