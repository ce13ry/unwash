# Unwash

Unwash teaches you to read Chinese if you already understand spoken Mandarin.

Many people who grew up hearing Mandarin can hold a conversation but can't read a menu or a family group chat. Most Chinese courses start them at "hello." Unwash skips the speaking lessons and teaches the characters for words they already know by ear, in 10–15 minutes a day.

It's a free, non-commercial web app designed for phones first. It teaches Simplified characters and is in an early trial.

## What you can do with it

- **Start at your own level.** A short placement check finds where your reading breaks down, from HSK 1 to HSK 6. HSK is China's standard Mandarin proficiency test.
- **Choose what you want to read.** Rank goals such as family messages, transit signs, delivery updates, or bank announcements. Your ranking decides which characters come first.
- **Take one lesson a day.** Each lesson teaches 5–10 new characters, Monday to Saturday. Sunday is for review.
- **Finish each goal by reading.** Every goal ends with a short passage and a comprehension question.
- **Practice whenever you like.** Flashcard decks for this week's characters and for everything you've learned are always open.

The course covers all 1,940 characters in HSK 1–6, with example words, about 2,900 practice sentences, and 13 reading goals.

## How it works

### Placement

You estimate your level and say how well you could read two everyday situations. You then read short excerpts and tap the characters you don't know. To place at a level, you need to know 80% of its sampled characters. If the result is unclear, you get more excerpts from the neighboring level.

### Daily lessons

| Step | What happens |
| --- | --- |
| **Warmup** | You see each character from the previous two days once. |
| **Learn** | Each card shows a character, its pronunciation, its meaning, and common words you may already say. If you know it, skip it and get another. |
| **Review** | You recall each new character correctly three times, in shuffled rounds. |
| **Read** | You read about three sentences built from today's characters and ones you should already know. Tap any you can't read, and they return in a later lesson. |

Each lesson mixes characters for your top goals with widely used ones that no goal covers. Unwash picks sentences that also test other characters at your level, so reading exposes gaps the placement check missed.

You decide when a character needs relearning. Unwash points out the ones you keep missing, but never sends a character back because of a flashcard score.

## How it compares

Unwash does one job: it turns spoken Mandarin into reading ability. For that job, it has three advantages over broader apps:

1. **It uses the Mandarin you have.** Lessons connect characters to words you already say, with no speaking drills.
2. **Your goals set the order.** You work toward something you want to read, and the app teaches the characters for it first.
3. **Reading is part of every lesson.** What you can't read in a sentence shapes what you learn next.

| App | What it focuses on | How Unwash differs | Choose it instead if you want |
| --- | --- | --- | --- |
| [HelloChinese](https://www.hellochinese.cc) | A full course: reading, writing, speaking, vocabulary, and grammar | Teaches only reading and assumes you understand speech | To learn Mandarin from scratch |
| [Skritter](https://skritter.com) | Handwriting, stroke order, and tones, with spaced repetition | Teaches recognition, then checks it in sentences | To write by hand, or to learn Traditional characters |
| [Du Chinese](https://duchinese.net) | A library of graded texts with native-speaker audio and a pop-up dictionary | Teaches the characters step by step and plans each day for you | Longer texts and more to read |
| [Han4ABC](https://apps.apple.com/us/app/id1453887399) | Characters by grade level, with stroke order and pronunciation quizzes | Orders characters by your reading level and goals | Cantonese pronunciation or stroke practice |

This comparison uses each app's public website or store listing as of December 2026. We haven't tested the apps side by side.

Unwash also has no points, hearts, or leaderboards.

### Current limits

- We haven't measured learning results, and the placement threshold hasn't been calibrated with learners.
- An AI agent reviewed the course content. A fluent speaker hasn't checked all of it.
- Some example words still have dictionary-style definitions, and a few readings have no recording.
- Review follows a fixed daily and weekly schedule, not spaced repetition.
- There's no Traditional track, handwriting practice, or offline mode yet.

## Try it locally

You need Node.js 24, Corepack, and Docker. From the repository root:

```sh
corepack pnpm install
docker compose up -d
corepack pnpm --filter @unwash/web test:scenarios
```

Open <http://127.0.0.1:5197/scenarios> and choose **Explore HSK 1–6**. The preview uses a disposable database and a sample sign-in, so it needs no accounts or keys. To test with real sign-in, follow the [hand testing guide](docs/runbooks/p5-hand-testing.md).

To run all the checks, use `corepack pnpm check`.

## Under the hood

Unwash is a TypeScript monorepo:

| Path | Contents |
| --- | --- |
| [`apps/web`](apps/web) | React and Vite web app |
| [`apps/api`](apps/api) | Hono and tRPC API, lesson logic, and curriculum tools |
| [`packages`](packages) | Shared configuration and design tokens |
| [`curriculum`](curriculum/README.md) | Versioned course content and recordings |

Data lives in PostgreSQL on Supabase, Clerk handles sign-in, and Vercel hosts the app. The server decides what you've learned, so you can stop partway through a lesson and resume at the same step. Published course versions never change, which keeps lessons you've already started stable.

## Project documentation

| Document | Use it for |
| --- | --- |
| [Product direction](docs/product.md) | Deciding what to build next |
| [Build chat prompt](docs/build-chat.md) | Starting a coding chat |
| [Feature specification](features.md) | Detailed learner behavior |
| [Technical specification](specs.md) and [decisions](docs/decisions/README.md) | Architecture and constraints |
| [Curriculum authoring](curriculum/README.md) and [publication](docs/runbooks/s04-curriculum.md) | Changing and releasing course content |
| [Runbooks](docs/runbooks/) | Operating and deploying the app |
| [Release checklist](docs/evidence/p5-release-checklist.md) | What's verified and what's still open before public launch |
| [Implementation history](milestone.md), [contracts](docs/contracts/), [reviews](docs/reviews/), and [evidence](docs/evidence/) | Earlier decisions, tests, and releases |
| [UI reference](docs/references/ui-reference.md) | Visual context |

Use the product direction and the owner's latest guidance to choose work. Use the running app, code, and tests to establish current behavior. Keep the checks on sensitive operations and data handling where they apply. For everyday development, a runnable change and a short verification note are enough.

## Content credits

Definitions are adapted from [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), and many sentences come from [Tatoeba](https://tatoeba.org/) contributors. Recordings come from Shtooka and [Audio-CMN](https://github.com/hugolpz/audio-cmn). The app's **Content credits** section lists the contributors and licenses.
