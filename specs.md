# Technical notes

What the code can't tell you by itself: the rules that protect learners, and the reasons behind the limits. For exact names, numbers and shapes, read the schema, migrations and tests. [`features.md`](features.md) covers what the app does, and the [decision notes](docs/decisions/README.md) explain the larger choices.

A number or limit here is only as good as its reason. If the reason no longer applies, question the number.

## How it fits together

One static React app and one API function run in a single Vercel project, on one address. The API uses Hono and tRPC, checks Clerk sessions, and is the only thing that talks to PostgreSQL on Supabase. Course content and recordings come from Cloudflare R2. The [README](README.md#under-the-hood) has a diagram.

Learning rules live in plain TypeScript in `apps/api/src`, separate from the request handlers. Everything a learner can do goes through the API, so a native app could use the same one later.

## Security

- **The session decides who you are.** Never accept a user ID from the browser. Limit every query on learner data to the signed-in account.
- **The browser never reaches the database.** The Unwash tables sit in a private schema that Supabase's own data API does not expose.
- **The live API has a restricted database login.** It cannot change the schema and has only the access each table needs. New tables need row-level security and explicit grants.
- **Secrets stay on the server.** Never log tokens, placement answers, or reminder addresses and keys. Reminder addresses work like passwords, so account exports leave them out.
- **Check every outside input** for type and size. Clerk webhooks must carry a valid signature and be safe to receive twice.
- **Reminders go only to known browser push services.** The server sends requests to those addresses, so an open list would let someone aim it elsewhere.
- **Analytics never include** email addresses, learner IDs or lesson text.

## Learning data

- **The server decides what is learned.** The app can animate an answer early, but only the server completes a lesson, character or goal.
- **One lesson a day** is enforced by a database constraint, so two tabs or devices cannot create two.
- **A lesson never changes once assigned.** It keeps its characters, course release, goal order and timezone, even if the learner changes settings or a new release goes live.
- **Published course releases never change.** Fix content with a new release. Lessons still point to the old ones, so keep their recordings and release files too.
- **Retries are safe.** Phones lose connections and people double-tap. Each action carries an ID, and the server saves the result in the same transaction as the change. A repeat within the retry window gets the first result back.
- **Progress inside a section is not saved.** Leaving restarts that section, so only finished sections reach the server.
- **Goal achievements happen once.** Reordering goals affects future lessons only.

### Dates and timezones

- The server's clock and the learner's saved timezone decide the date. The device's clock does not.
- Store a named timezone such as `America/Vancouver`. A fixed offset breaks when clocks change.
- A timezone change waits until the current day is over *and* the new zone has reached a later date. Otherwise someone could switch zones to get a second lesson. Only one change can be pending, with a daily limit.
- Lessons are created when opened, so there is no midnight job.

### What is kept, and why

| Data | Kept until | Reason |
| --- | --- | --- |
| This Week's Flashcards answers and difficulty decisions | The learner's week ends on Sunday night | Only the current week's deck reads them. |
| All Flashcards answers | Never stored | Nothing uses them. |
| Retry records | The retry window ends | They exist only to catch repeats. |
| Lesson assignment and completion events | About 90 days | They are for troubleshooting. The lesson itself holds the result. |
| Learned, sent-back and goal history | The account is deleted | It is the learner's progress. |
| Sunday reviews and reports | The account is deleted | Sunday review was removed on 2026-12-27, so nothing writes these now. Exports still include them. |

Before storing something new, name what reads it and the oldest record it can use. That sets how long to keep it.

The job that sends daily reminders runs every 15 minutes and also clears everyone's flashcard answers from past weeks. The other expired rows are cleared only when someone runs the [cleanup command](docs/runbooks/s02-database.md#retention-maintenance).

Deleting an account erases its learning data and leaves a marker so that a late webhook or restored backup cannot bring it back. The [database runbook](docs/runbooks/s02-database.md) covers cleanup, backups and restores.

## Staying free

Unwash must cost nothing to run. Vercel's free plan also requires it to stay non-commercial, so ads, subscriptions or other income need a new hosting decision first. Any paid plan needs the owner's approval.

| Limit | What it protects |
| --- | --- |
| 250 daily learners | Database space. Lesson and learning records stay until the account is deleted, at about 4 to 7 KB for each day studied. In a local estimate, 220 to 390 learners studying every day for six months fill 80% of the space. Look again when Supabase shows 200 MB. Nothing in the app enforces it. |
| About 23 API requests per learner a day | Vercel's monthly request allowance, at a goal of 1,000 daily learners. A full day at ten characters was measured at 25. |
| Vercel: 4 hours of processing a month | Shared with the owner's other Vercel projects. Checking a whole course release takes far longer than anything else in a request, so each server process does it once and shares the result. Never change that shared content. |
| Supabase: 500 MB stored, 5 GB downloaded a month | Flashcard answers used to take most of the space. Course releases used to take most of the downloads, so the server now loads them from R2. If R2 fails, it falls back to Supabase and downloads count again. |

Save lesson work once per section and flashcard answers in batches, because one request per card would use up the request budget. Recordings never change, so browsers can cache them for a long time.

Plans change. Check the current [Vercel](https://vercel.com/docs/plans/hobby), [Supabase](https://supabase.com/pricing), [Clerk](https://clerk.com/pricing) and [R2](https://developers.cloudflare.com/r2/pricing/) limits before inviting more people. Going over Vercel's limits can pause the whole site. Supabase can pause a quiet project, and [resuming it](docs/runbooks/s02-database.md#paused-project) is manual.

## Course content

- HSK 3.0 sets which characters each level covers. Unwash chooses the teaching order.
- Simplified and Traditional are separate courses with their own releases. A learner can choose a script only once a release for it is live.
- Lessons use prepared content. Nothing is generated by AI or text-to-speech while someone is learning.
- Every reading is chosen explicitly, because many characters have more than one. Never guess a recording from its Pinyin.
- Record the source and license of every recording, sentence and definition. A dataset's code license does not always cover its data.

The [authoring guide](curriculum/README.md) and [publishing runbook](docs/runbooks/s04-curriculum.md) have the steps.

## Shipping changes

- Merging to `main` deploys the live site. It does not change the database.
- Apply migrations by hand **before** merging code that needs them. Keep them compatible with the version already running, and fix an applied migration with a new one.
- There is one Supabase project, and it holds real progress. Back it up before a migration or course release.
- Use throwaway databases for local work and tests.
- CI runs `corepack pnpm check`. The Playwright browser tests run separately, so run them when you change a learner flow.

## Not included on purpose

- **Offline lessons.** Cached lessons could show or save the wrong progress. The service worker only shows reminders, and the build fails if it starts caching.
- **Extra infrastructure** such as Redis, job queues, a CMS or separate services. Add one when a measured problem needs it.
