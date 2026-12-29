# Product direction

Someone who can carry on a conversation in Mandarin should be able to spend 10–15 minutes with Unwash and gradually read the Chinese they already hear around them. Think of reading a family message, ordering from a menu, finding the right station exit, or navigating a phone setting. Those outcomes guide the teaching order. HSK 3.0 defines the character coverage we can measure.

## Where the app is today

| Area | What exists | Gap to the envisioned product |
| --- | --- | --- |
| Placement and planning | Reading self-estimate, situations and excerpts with unknown-character selection, a level range and 5–10 characters per lesson. The hosted release places learners across HSK 1–6. | The 80% threshold has not been calibrated with learners. |
| Real-world milestones | Range eligibility, ranking, progress, and an achievement challenge. The hosted release has choices in every range, with [49 to 91 characters](archive/evidence/hsk-1-6-v3-review.md) from each milestone's own levels. | Every goal ends with a [short reading passage](archive/evidence/hsk-1-6-v2-review.md). The passages have not been tried with learners. |
| Character and reading content | The hosted `hsk-1-6-v3` release covers all 1,940 HSK 1–6 characters with example words, about 2,900 open-licensed sentences, and recordings for all but a few readings. The AI agent [reviewed it](archive/evidence/hsk-1-6-v1-review.md). | About a quarter of the example words keep dictionary wording. A few readings have no recording. |
| Daily learning | A lesson every day, two-day warmup, teaching cards and Already Know replacement, rotating three-pass review, and in-context reading with unknown-character feedback | Keep the flow. Test whether it stays useful and fits the 10–15 minute goal across a longer curriculum, particularly on a phone. |
| Practice and progress | This Week’s Flashcards, All Flashcards and manual correction, Home progress and monthly activity history | Keep the weekly model. Validate the experience over several weeks as content and milestone choices expand. |
| Installed app | Learners can install the website on Android, iPhone and computers and open it from an icon. Settings shows how. It is the same deployment and needs a connection. | Run the [phone checklist](runbooks/installable-app.md). Google sign-in in the installed iPhone app is unproven. |
| Daily reminder | Home offers one optional reminder a day at a chosen time. It is sent only if the lesson is unfinished, and pauses after 7 days away. | Complete the [rollout](runbooks/s01b-vercel.md#turn-on-daily-reminders) and the [phone checks](runbooks/installable-app.md#reminder-checks). |
| Script and launch | Simplified HSK 1–6 is live. The same course in Traditional characters is built and appears once it is published. | Publish the [Traditional release](archive/evidence/traditional-hsk-1-6-v3-review.md). The [release checklist](release-checklist.md) tracks device, accessibility, and operational readiness. |

Sources: [Feature behavior](../features.md), [level registry](../curriculum/levels.json), [second release review](archive/evidence/transit-v2-review.md), and [release checklist](release-checklist.md).

## Build toward the full reading experience

Start with a slice that makes the app's promise tangible. For example, use the existing transit material and add a second reviewed goal such as menus or family messages, with an overlapping eligible range. Walk through placement, rank the two goals in both orders, and check that the learner sees a different teaching priority and reaches a real reading task. Include a phone-width check and a weekly practice walkthrough. Use original passages that sound like something a fluent speaker would actually read.

Expand Simplified Mandarin toward HSK 1–6 in usable releases. Measure coverage against a specific reviewed HSK 3.0 edition. Track the required unique characters at each level, their reviewed readings and audio, spoken examples, placement coverage, and milestone texts. Make a level available when a learner can start there, get a meaningful plan, and keep reading through the available content. Use the existing coverage simulator and review naturalness with a fluent reader. Keep progress and historical lessons intact when releasing new material, and inspect locked targets when planning a path for existing learners into newly added levels.

Use learner feedback to choose which reading goals to add next. Menus, family messages, phone UI, school, work, and news are examples from the original vision. A small trial can use a smaller curriculum while the supported range is clearly communicated.

## Keep the product recognizable

Preserve the existing weekly practice cadence, lesson mechanics, and calm interface. The original pitch gives the direction for real-world reading. Use current behavior for details where the pitch differs. The reading web app comes first. Native apps, Japanese, handwriting, and gamification are outside this build direction.
