# Unwash Product Specification — Working Draft v2.3 (Web App MVP)

## Using this reference

Use [Product direction](docs/product.md) to choose what to build. This document preserves the detailed feature design. Check the running app and tests for current behavior, and follow the owner's latest direction when it changes the design.

## 1. Product Overview

* **Product Goal:** Help heritage speakers move from **speaking Chinese to reading it**, using real-world text in focused **10–15 minute daily sessions**. Japanese may be supported later.
* **Target Audience:** Primarily university-age heritage speakers who know what words mean and how they are used when spoken aloud, but cannot confidently read the characters. They are motivated to reconnect with Chinese for family relationships, future work opportunities, or travel.
* **Platform (MVP):** Mobile-first responsive **Web Application**.
* **Design Philosophy:** Calm, distraction-free, non-gamified utility designed to blend into daily routines (focused morning lesson + casual transit/downtime flashcard checks + real-world reading). No leaderboards, XP, hearts, badges, or nagging push notifications. One optional daily reminder is allowed under the [reminder policy](docs/superpowers/specs/2026-12-27-daily-reminder-design.md).
* **Experience Character:** Warm and approachable while remaining quiet and academic—the kind of focused tool a user would comfortably open during downtime for a few flashcards.
* **Product Name:** **Unwash**.
* **Name Meaning:** A light play on “whitewashed,” not a heavy identity or assimilation statement. User-facing brand language should focus on the practical promise of helping people who already speak Chinese learn to read it.
* **Curriculum Baseline:** Use the current HSK 3.0 syllabus to define versioned level scope and coverage. Within that scope, Unwash uses its own heritage-speaker teaching order based on character frequency, spoken familiarity, prerequisites, and prioritized real-world milestones rather than copying exam order. Maintain a legacy HSK crosswalk for users who know only their former HSK 1–6 level. HSK labels communicate approximate scope/coverage; they do not dictate the daily sequence.
* **Pronunciation Quality:** Every published character reading must use an explicitly selected Pinyin/Zhuyin value and reviewer-approved audio. Correct pronunciation takes priority over voice novelty or variety. Audio may be pre-generated with TTS, but it must never be published solely on an automated result without a fluent/native Mandarin review.

### Experience at a Glance

**Create account → Choose script → Diagnose reading level → Set target and daily pace → Rank real-world milestones → Complete Monday–Saturday lessons → Consolidate learning in Sunday review**

Outside the scheduled lesson, users can open This Week’s Flashcards for a quick pass or use All Flashcards as an endless practice deck and character library.

---

## 2. Core Features & Flows

### A. Onboarding & Placement Diagnosis

1. **Account Entry:**
* Account creation or sign-in is required before onboarding begins.
* All diagnosis results, preferences, milestones, lesson history, and learning progress belong to the signed-in account; there is no anonymous learning mode in the MVP.
* A short branded welcome introduces the core promise in plain language: the user already speaks Chinese, and Unwash will help them learn to read it.


2. **Language & Script Preferences:**
* Choose script preference (Simplified / Traditional; Pinyin / Zhuyin).
* Simplified and Traditional are treated as separate learning tracks rather than interchangeable display styles. For the MVP, an account supports only one track, selected during onboarding; the script choice becomes permanently locked once learning begins.
* Pronunciation display stays fixed after onboarding for P4-E.


3. **Three-Step Reading Diagnosis:**
* **Step 1 — Approximate HSK Level:** Ask which HSK level the user believes they are around. Include a clear **`I don’t know`** option so prior familiarity with HSK is not required.
* **Step 2 — Practical Reading Questions:** Ask a short sequence of plain-language questions about recognizable situations, such as whether the user can read text messages, menus, family messages, or signs. Use these responses to narrow the estimated reading band. Match the situations to the level being checked, for example family texts at HSK 1 and bank announcements at HSK 5.
* **Step 3 — Edge Sentences:** Present short sentences near the edge of the estimated band. The user reads each sentence and taps every unknown character to fine-tune the recommended starting point. Use three sentences per level: one that mixes in the level below, one centered on the level, and one that mixes in the level above.
* Present the resulting recommended starting level for confirmation. The recommendation guides placement without framing the result as a score or test grade.
* Present one question or sentence task per screen. A simple progress bar shows how many items remain so the diagnosis feels guided and finite.
* Once onboarding is completed and learning begins, placement is permanent for the MVP and the diagnosis cannot be retaken.


4. **Learning Plan:**
* Confirm the diagnosed starting level and select a target **HSK range** (e.g., `HSK 1 – HSK 4`). The target must be above the starting level, unless the learner already starts at the highest available level.
* Set daily bundle size (**5–10 new characters per day**).
* Daily bundle size may be changed later from Settings; the new size applies to future daily lessons.


5. **HSK-Scoped Milestone Prioritization:**
* Available real-world categories are filtered strictly to the user’s selected **`[Start HSK, Target HSK]`** range:
* Categories **below** the starting level are treated as *assumed mastered* and excluded. When placement tests the starting level itself, that level also counts as known and lessons teach the levels above it, plus any characters the learner missed in placement. HSK 1 is always taught, since a learner placed there may be a beginner.
* Categories **above** the target level are treated as *out of scope* and hidden.


* After diagnosis and learning-plan setup, users rank all **eligible milestones** within their range by reordering a short list (typically around five milestones). The ordering determines character draw priority, but every eligible milestone must eventually be covered to complete the target HSK range. This ensures that even if a user stops before finishing the target level, they have already worked toward their highest-priority real-world outcomes.
* Each lesson picks its characters when it opens. Sent-back characters come first. Within the top-ranked goal, the lesson prefers characters that form real sentences with what the learner can already read, and may borrow up to two everyday characters such as 我 or 是 from later in the queue. Spare slots go to characters that few sentences use. Three in seven new characters, rounded down, are *core characters* that no ranked goal needs. They follow the HSK levels, the most used first, unless the split would leave a beginner with too little to read. Home shows progress through each level. The same rule picks an *Already Know* replacement. Sentences come from a shared bank and belong to no particular lesson.
* A milestone needs enough characters to support the ability it names. Finishing one lesson with a single related character must not unlock it.
* Users may reorder eligible milestones later. Reordering changes the priority of future character selection only: characters already learned remain learned, and characters not yet learned remain unlearned.



| Example HSK Range | Excluded (Assumed Known) | Eligible Milestones on Bar | Excluded (Out of Scope) |
| --- | --- | --- | --- |
| **HSK 1 → HSK 2** | — | *Tourist / Signs, Menus, Phone UI* | *School, Work, News, Politics* |
| **HSK 1 → HSK 4** | — | *Tourist / Signs, Menus, Phone UI, Family Texts, Casual Social* | *News, Politics* |
| **HSK 4 → HSK 6** | *Signs, Menus, Phone UI, Family Texts* | *School, Work, News, Politics* | — |

### B. Home Screen *(ref: Beta UI Screen 1)*

* **Navigation Model:** The experience is home-led rather than organized around a feature-heavy permanent navigation bar. The Home Screen acts as the central launch point for the daily lesson, flashcards, progress, and supporting views.
* **Settings Access:** A small, unobtrusive settings icon on the Home Screen opens preferences, milestone reordering, and sign-out without adding a permanent navigation destination.

* **Progress Card:**
* Displays the HSK range (e.g., `HSK 1 – HSK 4`), character ratio (e.g., `228 / 300`), a horizontal bar with eligible prioritized milestone nodes (e.g., `Family Texts → Menus → News`), and characters remaining until the next milestone (`72 chars to next milestone`).


* **Weekly Activity Strip (Mon–Sun):**
* Completed lesson day: solid green pill with checkmark (`✓`).
* Missed day: dashed outline with `×`.
* Current day: highlighted pill.
* Weekly review day (Sunday): star icon (`★`).
* The **Activity history** button opens an activity-only calendar that can move through previous weeks and months and shows total days learned since starting. It does not expose character-level history for individual dates in the MVP.
* Past Sunday entries provide access to their saved weekly performance sheets.


* **Primary Action Card:** **Today’s Lesson** (`Start` button; locks after completion until the next calendar day to prevent cramming). Once completed, the card changes to muted grey, reads **`Completed`**, and displays a live countdown until the next lesson unlocks.
* **Secondary Side-by-Side Buttons:** **This Week’s Flashcards** and **All Flashcards** (always accessible for downtime/transit).

### C. Today’s Lesson Flow *(Monday–Saturday; 10–15 min, locks until next calendar day)*

* **Guided Stage Structure:** The lesson is clearly divided into **Warmup → Learn → Review → Read**, with lightweight progress cues and seamless transitions so it still feels like one continuous session rather than a collection of separate features.
* **Section Checkpoints:** Progress is saved at the section level rather than after every card. If a user leaves mid-lesson, Home offers **`Resume Lesson`** and returns them to the beginning of the section they were in; previously completed sections remain complete.
* **Exit Warning:** Before leaving an unfinished section, warn the user that progress within the current section will be lost and that they will restart that section when they return.
* **Backward Navigation:** Users may return to a previous lesson section. Before doing so, warn that progress made after the destination section will be discarded and the affected section or sections will need to be completed again.

1. **2-Day Review (Built-In Warmup):**
* Runs *before* teaching new characters.
* Each character learned in the previous 2 days appears **once**.
* User can manually choose to send any forgotten character back to the *To-Learn Queue*.


2. **Teach New Characters *(ref: Beta UI Screen 2)*:**
* Header: Home icon, `Today's Lesson`, and progress bar (e.g., `1 / 10`).
* Content: **Pinyin or Zhuyin + Audio button** pill, large character in a grid box (`田字格`), core English gloss, and **common spoken compound words** (e.g., *名字, 汉字, 文字, 打字, 写字*).
* Audio never autoplays. Pronunciation plays only when the user deliberately selects the audio button.
* Each compound shows as `[word] [Pinyin or Zhuyin] - [English]`, using about four everyday spoken words that help the learner recognize the character. The card has no example sentence.
* **`Next`** button advances to the next card.
* **`I Already Know This Character`** skips the Lock-In Review and In-Context Reading for that character, immediately places it in the *Learned Pile*, and pulls a replacement into today’s bundle so it does not consume a daily slot.
* The skipped character is added to This Week’s Flashcards, the next available 2-Day Review, and the Sunday Weekly Review. These later appearances verify retention and allow the user to return it to the *To-Learn Queue* if needed.


3. **Lock-In Review *(ref: Beta UI Screens 3–4)*:**
* Flashcard front: bare character + `Tap to Reveal`; no pronunciation, audio, or meaning is shown before reveal.
* Flashcard revealed: Pinyin or Zhuyin + manual Audio button, character, English gloss, red **`Missed`** button, green **`Got it`** button. **`Missed`** is intentionally direct: it clearly communicates the incorrect outcome without adding punitive language.
* **Pass-3x Total Rule:** Each character tracks a `pass_count` (target: `3`) using round-based rotation:
* **`Got it`** increments `pass_count` by 1; once it reaches `3`, the character is cleared from the review loop.
* **`Missed`** leaves `pass_count` unchanged and moves the character to the back of the remaining queue.
* Each round shows the remaining characters in a new random order. The same character never appears twice in a row unless it is the only one left.




4. **In-Context Reading *(ref: Beta UI Screen 5)*:**
* Displays ~3 short sentences built from today’s characters combined with previously learned characters.
* The sentences also look for gaps in the learner's current level. Favor sentences whose other characters come from that level and have not appeared in an earlier lesson's reading, so a learner starting at HSK 2 finds the HSK 2 characters they don't know while learning HSK 3.
* Prompt: *"Select any unknown characters"*. Tapped characters highlight in red with an underline. Tapping is reserved exclusively for marking or unmarking a character as unknown; sentence characters do not play audio. Every character can be marked, including ones below the starting level and ones marked *Already Know*.
* **`Finish`** button:
* Highlighted characters → sent to the *To-Learn Queue* ahead of other characters, including ones from a level assumed known.
* Unhighlighted (recognized in context) characters → promoted to the *Learned Pile*.




5. **Lesson Completion Summary:**
* After the reading stage, show a concise completion page with a quick visual list of every character covered in the lesson, paired with its Pinyin or Zhuyin pronunciation according to the user’s preference.
* Keep the summary focused and easy to scan rather than presenting dense statistics or additional tasks.
* On an ordinary day, provide a clear **`Return Home`** action.
* When the lesson completes a milestone, replace **`Return Home`** with **`Continue`** so the achievement moment cannot be accidentally skipped.


6. **Milestone Achievement Moment (Milestone-Only):**
* Triggered *only* after the completion summary when that lesson finishes an eligible prioritized milestone.
* Uses a brief audio cue and restrained celebratory visual treatment such as confetti.
* Clearly explains the practical ability the user has unlocked and presents one real-world action prompt tied to that milestone (e.g., *"You can start reading common menu items—try ordering from a Chinese menu"*, or *"Try switching your phone language"*).
* The moment should feel warm and meaningful without introducing badges, points, or recurring challenge pressure. No daily nag challenges.
* Ends with a short passage in the milestone's own characters, a comprehension question and a hidden answer.
* Offers a final **`Return Home`** action. The Home progress card then links to **`Finished milestones`**, where the learner can reread each passage.



### D. Anytime Flashcards & Weekly Review

| Mode | Purpose | Card Sequence | Response / Consequence | Ending |
| --- | --- | --- | --- | --- |
| **Lesson Lock-In Review** | Prove initial recognition before contextual reading | Round-based rotation until each new character has 3 correct passes | **Missed** returns the card to the rotation; **Got it** adds one pass | Continues into In-Context Reading |
| **This Week’s Flashcards** | Casual practice of this week’s characters | Each character appears once per shuffled pass | **Missed/Got it** feeds the rolling difficulty check; no automatic demotion | **Try Again** or leave at any time |
| **All Flashcards** | Casual practice across the learned library | Endless randomized full-library cycles with no repeat inside a cycle | No scored response; user may manually send a character back to learn | Leave at any time and return to the library |
| **Sunday Weekly Review** | Weekly consolidation | Each character learned that week appears once | No scored response; user may manually send a character back to learn | Weekly performance summary |

* **This Week’s Flashcards:** Standalone, always-open deck of the week’s characters for quick commute/downtime review. It holds each character from lessons completed since Monday in the user’s local week, once, and starts empty each Monday. This includes characters marked *Already Know* or marked unknown in reading. Cards use the familiar **`Missed`** / **`Got it`** response controls. Each pass shows every character once in a new shuffled order regardless of the response, with no three-pass requirement. After the final card, offer **`Try Again`** to begin another shuffled pass.
  * Earlier characters can be practiced before today’s lesson is finished. Today’s characters join once that lesson is complete, and a character being taught again in an unfinished lesson is left out until then, so practice never reveals a character before it is taught. If the week has no characters yet and a lesson is available, show **Finish today’s lesson first** with a way to open the lesson. Sunday shows the whole week. An empty week directs the user to **All Flashcards**.
  * Track the result of each character’s five most recent appearances across practice passes, visits, and days. A character that was sent back and learned again starts a new count. Trigger the repeated-difficulty popup immediately when the third incorrect answer occurs within that rolling window—including three consecutive misses—without waiting for five total appearances.
  * The popup offers **`Send back to To-Learn`** or **`Keep Practicing`**, then resets the tracked incorrect count to zero and begins a fresh observation window. Practice results never automatically demote a learned character. A character that is no longer learned stays in the week’s deck without the popup.
* **All Flashcards Hub:** Opens to a combined practice-and-reference screen:
  * A prominent **`Start`** action launches an endless shuffled review deck containing all learned characters.
  * After reveal, practice cards offer **`Next character`** and the manual **`Send back to To-Learn`**. There are no **`Missed`** or **`Got it`** judgments and no repeated-difficulty check.
  * Each cycle shows every character in the learned library exactly once in randomized order. A character cannot repeat until all other characters in that cycle have appeared; after the full library is exhausted, reshuffle it and begin a new cycle automatically.
  * Exiting practice returns directly to the All Flashcards library without a required session summary, supporting sessions of any length.
  * A browsable character library displays every learned character with its Pinyin or Zhuyin pronunciation and several common compound examples. Compound examples show only the Chinese compound and its pronunciation, without an English translation.
  * Users can filter and organize the library by milestone, HSK level, pronunciation/Pinyin, or recently learned rather than being locked to a single ordering.
  * Selecting a character in the library plays its pronunciation audio; audio remains user-initiated.
  * Both the deck and library provide a manual **`Send back to To-Learn`** control for honest self-correction when a user realizes they forgot a character in real life.
* **Weekly Review (Sunday `★` slot):** Replaces the normal daily lesson on Sunday. Each character learned during that week appears once as an ordinary reveal-style flashcard. There are no **`Missed`** or **`Got it`** judgments and no multi-pass requirement; users may manually choose **`Send back to To-Learn`** for a forgotten character. No new characters are introduced that day. Characters already sent back that week are left out of the review. A review opened on Sunday can be finished until Monday ends. A skipped Sunday has no catch-up.
* **Weekly Performance Summary:** Completing the Sunday review opens a concise performance sheet showing days practiced, new characters learned, characters reviewed, characters sent back to learn, and milestone progress. A saved sheet never changes. Reopening Sunday after finishing shows it again. Previous performance sheets remain available from their Sunday entries in the expanded activity calendar.
* **Empty Sunday State:** If no characters were learned that week, Sunday displays a neutral message explaining that there is nothing to review and directs the user to practice with **All Flashcards** instead. No performance sheet is saved. If characters were learned but all of them were already sent back, Sunday says so and still offers the performance sheet.

---

## 3. Character Lifecycle (State Machine)

| State | Entry Condition | Exit / Next State |
| --- | --- | --- |
| **To-Learn Queue** | Default pool for `[Start HSK, Target HSK]`, ordered by user's ranked eligible milestones (re-queued items gently reinserted near the front). | Drawn into *Today's Bundle* (daily limit: 5–10). |
| **Today's Bundle** | Assigned at the start of a Monday–Saturday lesson. | Marked *Already Know* → *Learned Pile* and replaced in the bundle; otherwise, reaches `pass_count = 3` in Lock-In Review → *In-Context Reading*. |
| **Learned Pile** | Left unhighlighted in *In-Context Reading*, or marked *Already Know*. An *Already Know* character skips the remainder of the lesson flow but enters This Week’s Flashcards and the next available scheduled reviews for verification. | Remains here unless manually sent back or flagged in *2-Day Review* / *Weekly Review*. |
| **Re-Queued (Demoted)** | Highlighted as unknown in *In-Context Reading*, or manually sent back in *2-Day Review*, *Weekly Review*, *All Flashcards*, or the *This Week’s Flashcards* repeated-difficulty popup. | Returned to *To-Learn Queue*. |

---

## 4. User Stories

These stories summarize user intent; the detailed interaction rules in Section 2 are authoritative.

### Onboarding & Setup

* **US-01:** As a heritage speaker, I want a guided diagnosis so I receive an accurate starting point even if I do not know my HSK level.
* **US-02:** As a learner, I want to reorder the eligible real-world milestones in my HSK range so future lessons reflect my priorities without undoing progress.
* **US-03:** As a busy user, I want to choose 5–10 new characters per day so lessons fit into 10–15 minutes.

### Daily Lesson & Pacing

* **US-04:** As a returning user, I want a brief review of the previous two days so I can return forgotten characters to learning.
* **US-05:** As a heritage speaker, I want characters connected to pronunciation and familiar spoken compounds so I can map speech I know to writing.
* **US-06:** As a user who recognizes a character, I want to skip it without losing the daily slot while still verifying it in later reviews.
* **US-07:** As a learner, I want to prove recognition and then read new characters in context before they count as learned.
* **US-08:** As a disciplined learner, I want one scheduled lesson per day so I build retention rather than cram.

### Review, Accountability & Real-World Transfer

* **US-09:** As a commuter, I want quick flashcard passes that work even when I have only a few minutes.
* **US-10:** As an honest learner, I want repeated difficulty surfaced without automatic demotion so I remain in control of what returns to learning.
* **US-11:** As a user, I want an unscored Sunday review and saved weekly summaries so I can consolidate learning and see consistency without gamification.
* **US-12:** As a learner completing a milestone, I want to see the practical ability I unlocked so progress feels meaningful in real life.

---

## 5. Visual & Interaction Direction

* **Visual Mood:** Warm, approachable, quiet, and academic. The interface should feel suitable for both intentional study and low-pressure flashcard practice during downtime.
* **Cultural Expression:** Unmistakably designed for Chinese reading rather than resembling a generic modern productivity app. The foundation should be contemporary and highly usable, with restrained traditionally scholarly elements in typography, writing grids, spacing, borders, and other details. These elements should give the product character without becoming decorative clutter or pastiche.
* **Logo Direction:** The character **字** placed inside a Chinese character writing grid.
* **Core Palette:** Cream or papyrus white as the primary background and charcoal black for text and structure. Use muted jade green for primary actions, positive feedback, and progress; reserve deep red mainly for missed, forgotten, or user-marked unknown characters.
* **Theme Scope:** Light theme for the MVP. Dark mode is a later enhancement.
* **Typography:** Use clean modern interface type for navigation, controls, and supporting copy. Pair it with a bookish but everyday-readable Chinese typeface for featured characters and reading passages. The pairing should feel cohesive rather than dramatically contrasted, and the Chinese text should resemble typography users encounter in real reading contexts rather than ornamental calligraphy.
* **Layout Character:** Mobile-first, generous spacing, rounded but understated cards, strong typographic hierarchy, and large legible Chinese characters.
* **Product Voice:** Neutral and concise. Instructions should be direct, low-pressure, and easy to scan.
* **Pronunciation Emphasis:** Pronunciation is a primary bridge between the spoken language users already know and the written form they are learning. Pinyin or Zhuyin and easy-to-find audio should receive clear visual priority wherever a character is introduced or recalled, without overwhelming the character itself. Audio is always user-initiated and never autoplays.
* **Reference Image:** The supplied early interface concept is directional inspiration for tone, density, palette, card treatment, and lesson composition. It is **not** a fixed design system or a set of mandatory layout rules; later design work may refine or depart from it when that improves clarity and cohesion.
* **Feature Restraint:** Progressive disclosure should keep each screen focused on its current task. Lesson stages may be visibly distinct, but controls unrelated to the current stage should not compete for attention.

---

## 6. Out of Scope for v1 / Future Roadmap

* **Native mobile app & Home Screen Widget** (1 passive character/day on lock/home screen).
* **Japanese (Kanji + Kana) curriculum** (launch MVP with Mandarin first; keep data model script-agnostic).
* **Audio on individual compound words & full sentence TTS.**
* **Handwriting / stroke-order practice** (intentionally excluded to remain reading-focused).
* **Gamification elements** (leaderboards, hearts, badges, XP, push notification nags). The optional daily reminder never mentions streaks or missed days, and never follows up.
