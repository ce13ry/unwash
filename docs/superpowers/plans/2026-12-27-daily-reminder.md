# Daily Reminder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offer every learner reminders on Home, and send those who accept one gentle phone reminder at about 5 PM, only when today's lesson or Sunday review is unfinished.

**Architecture:** A Vercel schedule calls a protected API path every 15 minutes. The API finds due learners, claims their local day, rechecks completion, and sends through Web Push. The web app adds an offer on Home, a Settings section, and a service worker that only shows notifications.

**Tech Stack:** Hono, tRPC, Drizzle, PostgreSQL 17, React 19, Vitest, Playwright, `web-push` 4.0.0, `@types/web-push` 3.6.4.

**Spec:** `docs/superpowers/specs/2026-12-27-daily-reminder-design.md`

## Global Constraints

- Notification title: `Unwash`. Bodies: `Don't forget your daily lesson.` and `Don't forget your Sunday review.`
- Default time 5:00 PM (`1020` minutes after midnight), in 15-minute steps. The latest choice is 11:15 PM (`1395`), so a late run still falls on the same day.
- At most one reminder per account per local day. The sending window is two hours. The pause starts after 7 days without opening Unwash.
- Offer reminders on Home by default. Nothing is sent until the learner accepts, and permission is requested only from a tap.
- The service worker has no `fetch` handler and no cache.
- Never log or export endpoints, `p256dh`, or `auth`. Never put them in a URL.
- Use `https://unwash.vercel.app` as the push contact, not a personal email address.
- Pin exact dependency versions. New migrations use row-level security and minimal grants.
- Run independent checks at the same time: API tests, web tests, lint with typecheck, and the build. Run them all before each commit that touches their area.

## Review Focus

1. Reminders turned on, or moved to an earlier time, after that time has passed: nothing arrives until the next day. (Task 1)
2. One learner has broken data or a failing push service: everyone else still gets a reminder. (Task 2)
3. A learner's session expires and someone else signs in on the same device: the first learner's reminders stop there. (Task 4)
4. The learner closes the permission prompt without choosing: reminders stay off and can be tried again. (Task 4)
5. The device is offline when reminders are turned off or the learner signs out: the device still unsubscribes, and sign-out is not held up. (Task 4)

## File Structure

| File | Responsibility |
| --- | --- |
| `apps/api/drizzle/0024_daily_reminders.sql` | Two tables, grants, and policies |
| `apps/api/src/reminders.ts` | Reminder settings, device records, last-opened time |
| `apps/api/src/reminder-sender.ts` | Who is due, claiming the day, and one sending run |
| `apps/api/src/push.ts` | Endpoint allowlist, encryption, and delivery |
| `apps/web/public/push-worker.js` | Showing and opening notifications |
| `apps/web/src/reminders.ts` | Browser support, subscribing, and unsubscribing |
| `apps/web/src/ReminderSettings.tsx` | The Settings section |

---

### Task 1: Store reminder settings and devices

**Files:**
- Create: `apps/api/drizzle/0024_daily_reminders.sql`, `apps/api/src/reminders.ts`, `apps/api/test/reminders.integration.test.ts`
- Modify: `apps/api/src/database/schema.ts`, `apps/api/src/trpc.ts`, `apps/api/src/app.ts`, `apps/api/src/environment.ts`, `apps/api/src/account-export.ts`, `apps/api/test/account.integration.test.ts`

**Interfaces:**
- Consumes: `loadLearningAccount`, `lockLearningAccount`, `readAccountDay`.
- Produces, in `reminders.ts`:
  - `pushEndpoint`: a Zod schema for allowed endpoints
  - `type DeviceState = { minuteOfDay: number; enabled: boolean; publicKey: string | null }`
  - `getDevice(database, userId, { endpoint: string | null }, publicKey: string | null): Promise<DeviceState>`
  - `enableDevice(database, userId, { minuteOfDay, subscription: { endpoint, keys: { p256dh, auth } } }, clock?: () => Date): Promise<{ minuteOfDay: number }>`
  - `setReminderTime(database, userId, { minuteOfDay }, clock?): Promise<{ minuteOfDay: number }>`
  - `disableDevice(database, userId, { endpoint }): Promise<void>`
  - `recordOpen(database, userId, clock?): Promise<void>`
- Produces, in tRPC: mutations `reminders.getDevice`, `reminders.enable`, `reminders.setTime`, `reminders.disable`. `getDevice` is a mutation so the endpoint travels in the body.

**Tables:**

| Table | Columns |
| --- | --- |
| `unwash.reminder_settings` | `user_id` primary key, cascades from `users`; `minute_of_day smallint` default 1020, check `between 0 and 1395` and divisible by 15; `last_opened_at timestamptz not null`; `last_reminder_date date` |
| `unwash.push_subscriptions` | `id uuid` primary key; `user_id`, cascades from `users`, indexed; `endpoint text` unique, at most 2048 characters; `p256dh text`; `auth text`; `created_at timestamptz` default now |

Grant `unwash_api` `SELECT, INSERT, UPDATE` on settings and `SELECT, INSERT, UPDATE, DELETE` on subscriptions, with matching policies.

- [ ] **Step 1: Write failing tests** in `reminders.integration.test.ts`, using `disposableDatabase` and the runtime role as `weekly.integration.test.ts` does:
  - `starts off at 5 PM`: `getDevice(..., { endpoint: null }, 'key')` equals `{ minuteOfDay: 1020, enabled: false, publicKey: 'key' }` and creates no row.
  - `enables a device and keeps one time per account`: enabling two endpoints gives two subscriptions and one settings row. `getDevice` reports `enabled: true` for each.
  - `moves a shared device to the newest account`: enabling learner A's endpoint as learner B leaves one row, owned by B.
  - `does not disable another learner's device`: B calling `disableDevice` with A's endpoint leaves A's row.
  - `rejects unsafe endpoints`: `pushEndpoint.safeParse` fails for `http://fcm.googleapis.com/x`, `https://127.0.0.1/x`, `https://fcm.googleapis.com.evil.test/x`, `https://user@fcm.googleapis.com/x`, and `https://fcm.googleapis.com:8443/x`. It passes for one address on each allowed host.
  - `starts tomorrow when today's time has passed`: enabling at 18:00 local with 1020 sets `last_reminder_date` to today. Enabling at 16:00 leaves it null. Moving the time from 1140 to 1020 at 18:00 also sets it to today.
  - `keeps today's reminder when a second device is added`: enabling another device at 17:05 with the time unchanged leaves `last_reminder_date` null.
  - `limits devices`: an eleventh device removes the account's oldest one.
  - `records opens at most hourly`: calls at 10:00, 10:30, and 11:01 leave 10:00, 10:00, and 11:01. With no settings row, nothing is created.
  - In `account.integration.test.ts`: the export has a `reminderSettings` section with time and last-opened values and contains no endpoint or key. Purging an account removes both kinds of row.
- [ ] **Step 2: Run** `corepack pnpm --filter @unwash/api exec vitest run test/reminders.integration.test.ts` with `TEST_DATABASE_URL` set. Expected: FAIL, module missing.
- [ ] **Step 3: Add the migration and matching `schema.ts` tables**, `reminderSettings` and `pushSubscriptions`.
- [ ] **Step 4: Implement `reminders.ts`.** Allowed hosts are `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, and `*.notify.windows.com`. Take the account lock with `lockLearningAccount`. A missing time zone throws `CONFLICT` / `TIMEZONE_REQUIRED`. "Starts tomorrow" applies only when the time changes or the account had no devices.
- [ ] **Step 5: Connect it.** Add optional `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `CRON_SECRET` to `ServerBindings`, and `pushPublicKey: string | null` to `TrpcContext` (null unless both VAPID keys are set). Call `recordOpen` after `getDashboard` succeeds in the `home.getDashboard` procedure, which adds no extra request. Add the export section.
- [ ] **Step 6: Run** the new file, `account.integration.test.ts`, and `migrations.integration.test.ts` as three parallel commands. Expected: PASS.
- [ ] **Step 7: Commit** `feat: store daily reminder settings and devices`.

### Task 2: Decide who is due and send

**Files:**
- Create: `apps/api/src/push.ts`, `apps/api/src/reminder-sender.ts`, `apps/api/test/push.test.ts`, `apps/api/test/reminder-sender.integration.test.ts`
- Modify: `apps/api/package.json`, `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 1's tables; `getAction`, `findLesson`, `selectQueue`, `hasReport`, `readAccountDay`.
- Produces:
  - `type PushTarget = { endpoint: string; p256dh: string; auth: string }`
  - `type PushSender = (target: PushTarget, body: string) => Promise<'sent' | 'gone' | 'failed'>`
  - `createPushSender(keys: { publicKey: string; privateKey: string }): PushSender`
  - `sendDueReminders(database: NodePgDatabase, send: PushSender, clock?: () => Date): Promise<{ claimed: number; sent: number; gone: number; failed: number }>`

- [ ] **Step 1: Install** `web-push@4.0.0` as a dependency and `@types/web-push@3.6.4` as a development dependency of `@unwash/api`.
- [ ] **Step 2: Write failing tests.**
  - `push.test.ts`, with `web-push` mocked: status 201 returns `sent`; 404 and 410 return `gone`; 429, 500, and a timeout return `failed`. The payload is `{"body":"Don't forget your daily lesson."}`. Options include `TTL: 7200`, `timeout: 5000`, `topic: 'daily-reminder'`, and the contact address above.
  - `reminder-sender.integration.test.ts`, with a recording `send`. The learner is in `America/Los_Angeles` and the time is 1020 unless stated:
    - `reminds about an unfinished lesson`: a Tuesday at 17:05, both not started and half done, sends the lesson body once.
    - `stays silent after the lesson is completed`: sends nothing.
    - `uses the Sunday wording, and stays silent once the report is saved`.
    - `stays silent when there is no lesson to do`.
    - `respects the window`: nothing at 16:59, one at 17:00, one at 18:59, nothing at 19:00.
    - `sends once per day`: runs at 17:00 and 17:15 send once in total. Two runs started with `Promise.all` also send once.
    - `pauses after 7 days and resumes`: nothing when last opened 7 days and 1 minute ago; one after `recordOpen`.
    - `follows a time zone change`: uses the new zone after its effective time and the old zone before it.
    - `handles daylight saving`: a 02:30 reminder on 2026-03-08 arrives once, at 03:00 local. A 01:30 reminder on 2026-11-01 arrives once although 01:30 happens twice.
    - `reaches every device and removes gone ones`: with results `sent` and `gone`, only the `sent` device remains.
    - `continues past a broken learner`: one learner lacks a learning profile and another's send throws. A third learner still gets a reminder.
    - `skips deleted accounts`.
- [ ] **Step 3: Run both files in parallel.** Expected: FAIL.
- [ ] **Step 4: Implement `push.ts`.** Catch every error and return a result. Never log the error object, because it contains the endpoint.
- [ ] **Step 5: Implement `reminder-sender.ts`.** One query selects candidates by effective time zone, window, last-opened time, and unclaimed day. For each, one transaction updates `last_reminder_date` where it differs from today, then checks what is unfinished. Commit before sending. Handle at most 3 learners at once, and start no new learner after 20 seconds; the next run picks up the rest.
- [ ] **Step 6: Run both files in parallel.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: send due daily reminders`.

### Task 3: Run it on a schedule

**Files:**
- Modify: `apps/api/src/app.ts`, `apps/api/test/app.test.ts`, `scripts/build-vercel.mjs`, `scripts/check-vercel-build.mjs`, `apps/api/.env.example`

**Interfaces:**
- Consumes: `sendDueReminders`, `createPushSender`, and the existing `probeAuthorized(header, token)`.
- Produces: `POST /api/reminders/send`; optional `pushSender?: PushSender` in `AppDependencies`.

- [ ] **Step 1: Write failing tests** in `app.test.ts`: the path returns 401 with no header, a wrong secret, a missing `CRON_SECRET`, or one under 32 characters, and never calls the sender. With the right secret but no VAPID keys it returns 503. With everything set it returns 200 and only the four counts.
- [ ] **Step 2: Extend the build check:** `config.schedules` equals `{ 'daily-reminder': { schedule: '*/15 * * * *', path: '/api/reminders/send' } }`, and an unauthenticated POST to the built API returns 401.
- [ ] **Step 3: Run** `app.test.ts` and `corepack pnpm build` in parallel. Expected: both FAIL.
- [ ] **Step 4: Add the route, the schedule, and three blank entries in `.env.example`.** Log one `DAILY_REMINDERS_SENT` line with counts only. Report an unexpected failure through the existing telemetry and return 500.
- [ ] **Step 5: Run both again in parallel.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: schedule daily reminders`.

### Task 4: Turn reminders on and off in the app

**Files:**
- Create: `apps/web/public/push-worker.js`, `apps/web/src/reminders.ts`, `apps/web/src/reminders.test.ts`, `apps/web/src/ReminderSettings.tsx`, `apps/web/src/ReminderSettings.test.tsx`
- Modify: `apps/web/src/api.ts`, `apps/web/src/App.tsx`, `apps/web/src/App.test.tsx`, `apps/web/src/LearningHome.tsx`, `apps/web/src/LearningSettings.tsx`, `apps/web/src/styles.css`, `apps/web/browser/installable.e2e.mjs`, `apps/web/browser/built-app.e2e.mjs`, `scripts/check-vercel-build.mjs`, `eslint.config.mjs`

**Interfaces:**
- Consumes: Task 1's tRPC mutations; `isAppleTouchDevice` from `install.ts`. In `api.ts`, the client names are `getDevice`, `enable`, `setTime`, and `disable`, on the `reminders` router.
- Produces, in `reminders.ts`:
  - `reminderSupport(): 'ready' | 'install' | 'blocked' | 'unsupported'`
  - `currentEndpoint(): Promise<string | null>`
  - `subscribeDevice(publicKey: string, userId: string): Promise<PushSubscriptionJSON | null>`, null when permission is not granted
  - `removeDevice(getToken): Promise<void>`
  - `releaseOtherLearner(userId: string): Promise<void>`
- Produces: `<ReminderSettings getToken accountId hasTimezone />`.

**Copy:**

| State | Text |
| --- | --- |
| Heading and intro | `Daily reminder` / `Get one reminder a day if your lesson or Sunday review isn't finished.` |
| Controls | `Reminder time`, `Turn on reminders`, `Turn off on this device`, `Save reminder time` |
| On | `Reminders are on for this device. They may arrive up to 15 minutes late.` |
| Install needed | `To get reminders on iPhone or iPad, add Unwash to your Home Screen and open it from there.` |
| Blocked | `Notifications are blocked for Unwash. Allow them in your browser or phone settings.` |
| Unsupported or no key | `Reminders aren't available on this device.` / `Reminders aren't available right now.` |
| No time zone | `Set your initial time zone on Home first.` |
| Failure | `Reminders could not be updated. Try again.` |

- [ ] **Step 1: Write failing tests.**
  - `reminders.test.ts`: iPhone outside the installed app gives `install`; denied permission gives `blocked`; no `PushManager` gives `unsupported`. Permission is requested before any other awaited work, so the tap still counts. A dismissed prompt returns null and creates no subscription. A subscription made with a different key is replaced. `releaseOtherLearner` unsubscribes when the stored owner differs and does nothing when it matches. `removeDevice` unsubscribes locally when the server call rejects.
  - `ReminderSettings.test.tsx`: each state above shows its text. The time list has 94 options from 12:00 AM to 11:15 PM with 5:00 PM selected. Turning on sends the selected time. A server failure after subscribing unsubscribes the device and shows the failure text. A dismissed prompt leaves **Turn on reminders** available.
  - `App.test.tsx`: sign-out waits for `removeDevice`, but continues when it fails or takes more than 3 seconds.
- [ ] **Step 2: Run the three files in parallel.** Expected: FAIL.
- [ ] **Step 3: Implement `push-worker.js`.** On `push`, always show a notification with the received body, falling back to the lesson wording if the payload is unreadable, because browsers can revoke silent subscriptions. Use tag `daily-reminder` and icon `/icon-192.png`. On click, close it and focus an open Unwash window without navigating, so unsaved lesson work is kept; otherwise open `/home`. Add service worker globals for this file in `eslint.config.mjs`.
- [ ] **Step 4: Implement `reminders.ts`, `ReminderSettings.tsx`, and the API client entries.** Register the worker only when reminders are turned on. Store the owner in `localStorage` as `unwash.reminder-owner`.
- [ ] **Step 5: Connect the app.** Pass `accountId` from `LearningHome` through `LearningSettings`, and place the section above **Install the app**. Call `releaseOtherLearner` when a signed-in account mounts. Call `removeDevice` in `signOut` after the unsaved-lesson confirmation.
- [ ] **Step 6: Extend the browser checks.** In `installable.e2e.mjs`, run the existing `checkScreen` with the section visible at 320 and 390 px, and check the iPhone install text. In `built-app.e2e.mjs`, register the worker under the deployed headers, deliver a push with DevTools `ServiceWorker.deliverPushMessage`, and expect one notification with the lesson body. In the build check, assert that the worker file exists and contains no `fetch` listener or `caches`.
- [ ] **Step 7: Run in parallel** the web tests, `test:p1-browser`, and lint with typecheck. Build, then run `test:install-browser`. Expected: PASS.
- [ ] **Step 8: Commit** `feat: add daily reminder settings`.

### Task 5: Offer reminders on Home

**Files:**

- Create: `apps/web/src/ReminderOffer.tsx`, `apps/web/src/ReminderOffer.test.tsx`
- Modify: `apps/web/src/reminders.ts`, `apps/web/src/ReminderSettings.tsx`, `apps/web/src/LearningHome.tsx`, `apps/web/src/styles.css`, `apps/web/browser/installable.e2e.mjs`

**Interfaces:**

- Consumes: `reminderSupport`, `currentEndpoint`, `subscribeDevice`, and the `getDevice` and `enable` client calls.
- Produces: `<ReminderOffer getToken accountId />`; `declineOffer(userId: string): void` and `offerDeclined(userId: string): boolean` in `reminders.ts`, stored in `localStorage` as `unwash.reminder-declined.<userId>`.

**Copy:** `Get a reminder at 5:00 PM if your daily lesson isn't finished?` (with the account's saved time), `Turn on reminders`, `Not now`. Success: `Reminders are on. You can change the time in Settings.` Failure uses Task 4's text.

- [ ] **Step 1: Write failing tests** in `ReminderOffer.test.tsx`:
  - It appears when support is `ready`, this device has no subscription, the learner has not declined, and a public key exists.
  - It does not appear for `install`, `blocked`, or `unsupported`, when already on, or after declining. It makes no API call when support or a past decline already rules it out.
  - It never requests permission on its own. **Turn on reminders** requests it and enables the device at the account's time.
  - **Not now** hides it and it stays hidden after remounting. Another learner on the device still sees it.
  - Closing the permission prompt leaves the offer in place. A failed lookup shows nothing on Home.
  - In `ReminderSettings.test.tsx`: turning reminders off records a decline, so Home does not offer them again.
- [ ] **Step 2: Run both files in parallel.** Expected: FAIL.
- [ ] **Step 3: Implement the offer** as a card below the main Home action, so the lesson stays first. Show it only when the learner has a time zone.
- [ ] **Step 4: Extend `installable.e2e.mjs`** to run `checkScreen` with the offer visible at 320 and 390 px.
- [ ] **Step 5: Run in parallel** the web tests, `test:p1-browser`, and lint with typecheck. Expected: PASS.
- [ ] **Step 6: Commit** `feat: offer daily reminders on Home`.

### Task 6: Record the policy, rollout, and phone checks

**Files:**
- Modify: `features.md`, `specs.md`, `milestone.md`, `docs/product.md`, `docs/runbooks/installable-app.md`, `docs/runbooks/s01b-vercel.md`

- [ ] **Step 1: Update the product documents.** Replace the open push-notification items with the approved policy and keep the ban on nagging. State that the service worker shows notifications only and that there is still no offline support.
- [ ] **Step 2: Write the rollout steps** in `s01b-vercel.md`, in this order, for the user to run:
  1. Generate keys with `corepack pnpm --filter @unwash/api exec web-push generate-vapid-keys`.
  2. Add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and a random `CRON_SECRET` of at least 32 characters to Vercel Production. Never paste them in chat.
  3. Apply migration 0024 with `apply-unwash-migrations.ps1`.
  4. Merge, then confirm that the schedule appears in Vercel and its first run returns 200.

  Include how to stop reminders: disable the schedule in Vercel. Changing the VAPID keys makes every learner turn reminders on again.
- [ ] **Step 3: Add phone checks** to `installable-app.md` for Android Chrome and the installed iPhone app: accept the offer on Home, receive one with the app closed, tap it, finish the lesson and receive none the next time, turn reminders off, and sign out. Mark them **not yet tested**.
- [ ] **Step 4: Run the full check in parallel parts:** API tests; web tests; `tokens:check`, `format:check`, lint, and typecheck; and the build. Then run `test:install-browser`. Expected: all PASS.
- [ ] **Step 5: Commit** `docs: add the daily reminder policy and rollout`.
