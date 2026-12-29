# Daily reminder design

**Status:** approved by the user on 2026-12-27, with a 5:00 PM default and the wording below. The user then asked for reminders on by default and approved the Home offer below as the way to do that.

## Intent

Help learners remember the daily lesson without nagging them. This sets the low-pressure notification policy that `milestone.md` and `specs.md` require before push notifications are added.

## What the learner gets

- Home offers reminders the first time a learner opens it on a device that supports them: **Turn on reminders** or **Not now**. Phones require this tap, so reminders cannot start without it. **Not now**, or turning reminders off, stops the offer for that learner on that device.
- Settings has a **Daily reminder** section for changing the time or turning reminders on or off later.
- The time picker starts at 5:00 PM and has 15-minute steps. The time belongs to the account and uses its effective learning time zone. Each device has its own on/off switch.
- The browser asks for permission only after the learner turns reminders on. An iPhone or iPad browser shows the install steps instead, because reminders need the Home Screen app there. Blocked and unsupported browsers get a short explanation.
- Monday to Saturday: **Don't forget your daily lesson.** Sunday: **Don't forget your Sunday review.** The title is **Daily lesson** or **Sunday review**, because phones already show the app's name. Tapping either opens Unwash.

## Rules

- Send nothing if today's lesson is completed or, on Sunday, the weekly report is saved. Check this immediately before sending. A lesson that is started but unfinished still gets a reminder.
- Send nothing when there is no lesson to do.
- Send at most one reminder per account per local day to each enabled device. Never send a follow-up.
- Send only within two hours after the chosen time, so an outage does not cause a late-night reminder.
- Pause after 7 days without opening Unwash. Opening it on any device resumes reminders.
- No streaks, guilt, missed-day messages, or lesson content in a notification.
- Turning reminders off or signing out removes that device's subscription. Account deletion removes all reminder data. Subscriptions that the push service reports as gone are removed.
- Account export includes reminder settings but not push addresses or keys, which act as credentials.

## Approaches

1. **Web Push from the existing API, run by a Vercel schedule (chosen).** Free, with no new service holding learner data. Runs every 15 minutes, and the free plan can start a run up to 15 minutes late.
2. **Supabase Cron calling the API.** Allows tighter timing, but adds database extensions and stores a secret in the database.
3. **A hosted service such as OneSignal.** Less sending code, but adds a third party, its script, and learner data outside Unwash.

The user approved the first approach as part of the recommended design.

## Constraints and builder calls

- Declare the schedule in the generated `.vercel/output/config.json`. Protect its API path with `CRON_SECRET`, and reject requests when the secret is missing.
- Add a service worker that handles only `push` and `notificationclick`. It has no `fetch` handler and no cache, so the v1 ban on cached lessons still holds.
- Use a maintained Web Push library for encryption and signing. Keep the private key on the server only.
- Accept only HTTPS endpoints on known browser push hosts, because the server sends requests to them.
- Claim the local day in the database before sending, so overlapping runs cannot send twice. A failed send is not retried that day.
- An endpoint belongs to one account at a time, so a shared device never gets another learner's reminder.
- Never log endpoints or keys.
- Add new migrations with row-level security and minimal grants, following the existing ones.

## Verification

- Automated tests cover the completed-lesson and Sunday skips, time zones and daylight saving, overlapping runs, the 7-day pause, expired subscriptions, sign-out, deletion, export, and the protected path.
- Browser tests cover the Settings states and service worker. The build check covers the schedule and service worker file.
- A real iPhone and Android phone must each receive a reminder, and receive none after finishing the lesson, before this is called finished.

## Not included

Flashcard reminders, email, offline lessons, caching, and app-store packaging.
