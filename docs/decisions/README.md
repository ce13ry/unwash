# Decision notes

The larger choices, why they were made, and what would change them. These are reasons, not rules: if a reason no longer holds, say so.

To add one, write a few lines in the same shape. When a decision changes, edit its note and mention what it replaced. The original long records are in the [archive](../archive/decisions/).

## Host on Vercel's free plan

*2026-12-23. Replaced Cloudflare Workers.*

**Why:** Cloudflare's free plan allows 10 ms of processing per request, and a small test already went over it at times. Vercel has no such limit and runs beside the database.

**Revisit if** Unwash earns any money, because the free plan is for non-commercial use, or if it nears the monthly request limit.

## Use Supabase for the database

*2026-12-23. Replaced Neon.*

**Why:** Neon's free plan limits how many hours the database can be awake, which would have capped daily learners at roughly 30 to 40. Supabase is used only as PostgreSQL. Its sign-in, storage and data API are not used.

**Revisit if** the 500 MB of space or 5 GB of monthly downloads becomes too small.

## Connect through Supabase's transaction pooler

*2026-12-23. Replaced Cloudflare Hyperdrive.*

**Why:** many short-lived server instances would otherwise use up the database's connections. Each instance keeps a small reusable pool and always verifies the server's certificate. This mode does not support named prepared statements.

**Revisit if** hosting or the database provider changes.

## Use Clerk for sign-in

*2026-12-23.*

**Why:** it handles email codes, Google sign-in and account recovery, and also supports native apps. Clerk only proves who someone is. Unwash keeps its own learner record, created on first use so that a late webhook cannot block anyone.

**Revisit if** moving from development to production keys proves impractical. User IDs change in that move, so learner records must be relinked first.

## Make every action safe to repeat

*2026-12-23.*

**Why:** phones lose replies and resend. Each action has an ID, and its result is saved together with the change. These records expire after 48 hours so they do not fill the database.

**Revisit if** the app ever allows offline use, which would need a longer window.

## Give the live API a restricted database login

*2026-12-23.*

**Why:** a mistake or break-in through the API should not be able to change the schema or skip access rules. A separate operator login applies migrations.

**Revisit if** the database provider changes.

## Apply migrations by hand

*2026-12-23.*

**Why:** every merge deploys automatically, and a bad schema change can damage real progress. A ledger in the database records what ran and rejects edited or missing files.

**Revisit if** manual steps start causing more mistakes than they prevent.

## Keep encrypted backups on the owner's PC

*2026-12-23.*

**Why:** Supabase's free plan has no automatic backups. The weak point is that losing the PC loses every backup.

**Revisit before** opening Unwash to people beyond friends.

## Publish the course as fixed snapshots

*2026-12-23.*

**Why:** a lesson must not change under a learner. Each release is stored whole, and a pointer selects the live one, so going back is quick. Course files live in Git, so no CMS is needed.

**Revisit if** someone who does not use Git needs to edit the course.

## Convert the Traditional course from the Simplified one

*2026-12-28.*

**Why:** the goal was the same course in Traditional characters, and one source keeps the two from drifting apart. Characters that split or merge are checked by hand in `traditional-forms.ts`. It uses Taiwan character forms but keeps mainland vocabulary and pronunciation.

**Revisit if** learners need Taiwan vocabulary, which would make it a separate course.

## Load course content from Cloudflare R2

*2026-12-28. Replaced loading it from Supabase.*

**Why:** each server start downloaded about 9.4 MB from Supabase, which allows 5 GB a month. A second script would have competed for the same allowance. R2 does not charge for downloads. The server checks each file against its published hash and falls back to the copy in Supabase, so an R2 outage does not stop lessons.

**Revisit if** the `RELEASE_FILE_FALLBACK` log entry appears often.

## Serve recordings from Cloudflare R2

*2026-12-23.*

**Why:** downloads are free, and recordings stay independent of app deployments. File names come from their contents, so a file never changes at the same address.

**Revisit if** a recording needs restricted access, because everything there is public.

## Set the timezone automatically

*2026-12-25.*

**Why:** the browser's timezone is nearly always right, so asking everyone adds a step for little gain. Learners are asked only if detection fails, and can change it in Settings.

**Revisit if** learners often report the wrong day.

## Save flashcard answers in batches

*2026-12-26.*

**Why:** one request per card would use most of the daily request budget. Answers are sent every ten cards, when a pass ends, on leaving, and after a difficulty decision. Closing the browser can lose up to nine answers, which is fine because practice never changes what is learned.

**Revisit if** practice starts to affect what is learned.

## Keep flashcard answers for the current week only

*2026-12-28. Replaced 35 days.*

**Why:** the deck starts empty each Monday, so nothing reads older answers. The 35 days dated from when All Flashcards also fed the difficulty check.

**Revisit if** a feature needs to look further back. Start from what it reads.

## Include our own fonts

*2026-12-23.*

**Why:** Chinese characters look different across devices, and learners need consistent shapes. Simplified and Traditional use separate fonts.

**Revisit if** font downloads slow lessons on phones.
