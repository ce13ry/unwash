# Installable app runbook

Unwash can be installed from the browser on Android, iPhone and computers. The installed app is the live website in its own window. It needs a connection and stores no lessons offline.

## Phone checklist

**Status: not yet tested on a real phone.** Only `main` is deployed, so run this on <https://unwash.vercel.app> after merging. Record the phone, system version and browser with each result.

| Step | Android Chrome | iPhone Safari |
| --- | --- | --- |
| 1. Sign in on the website and open Settings. | **Install the app** shows an **Install Unwash** button. Chrome can take about 30 seconds of use to offer it. | **Install the app** shows the Share steps. |
| 2. Install it. | Use the button. | Tap Share, then Add to Home Screen. Leave **Open as Web App** on if it is shown. |
| 3. Check the icon. | 字 is centered and not cut off. | 字 is centered and not cut off. |
| 4. Open it from the icon. | No address bar. | No address bar. |
| 5. Open Settings in the app. | The install help is gone. | The install help is gone. |
| 6. Sign out, then sign in with an email code. Switch to the mail app and back. | The code screen is still there and accepts the code. | Same. The email field does not zoom the page. |
| 7. Sign out, then sign in with Google. | You return to the app, signed in. | You return to the app, signed in. **This is the least certain step.** Note whether a browser sheet opens, and what it shows at the end. |
| 8. Close the app fully and reopen it. Try again the next day. | Still signed in. | Still signed in. |
| 9. Play a pronunciation. On iPhone, also try with the silent switch on. | Audio plays only after a tap. | Audio plays only after a tap. Note what the silent switch does. |
| 10. Finish a lesson. | Every button is easy to reach, and none sits under the system bar. | Every button is easy to reach, and none sits under the notch or home bar. |
| 11. Rotate the screen on Home, in a lesson and in Settings. | Nothing is cut off or scrolls sideways. | Same, and the text does not grow. |
| 12. In Settings, use **Download my data**. | The file is saved. | You can save the file and get back to the app. |

## Reminder checks

**Status: not yet tested on a real phone.** Complete the [rollout steps](s01b-vercel.md#turn-on-daily-reminders) first. Use Android Chrome and the installed iPhone app. Record the phone and system version with each result.

| Step | Expected result |
| --- | --- |
| 1. Open Home for the first time. | A **Daily reminder** card appears below the lesson. The phone does not ask about notifications yet. In iPhone Safari, the card does not appear. |
| 2. Tap **Turn on reminders**, then **Allow**. | The card says reminders are on. |
| 3. In Settings, set the reminder time to the next quarter hour. Leave the lesson unfinished and close the app. | One reminder arrives within about 15 minutes of that time. |
| 4. Tap the reminder. | Unwash opens. If it was already open, it stays on the same screen. |
| 5. The next day, finish the lesson before the reminder time. | No reminder arrives. |
| 6. On Sunday, leave the review unfinished. | The reminder is titled **Sunday review** and says **Don't forget your Sunday review.** On Android, the small icon at the top of the screen is the Unwash character. |
| 7. Tap **Turn off on this device** in Settings. | No reminder arrives the next day, and Home does not offer reminders again. |
| 8. Turn reminders on again, then sign out. | No reminder arrives while signed out. |

A learner who taps **Don't Allow** must change this in the phone's settings. Unwash cannot ask again. Removing the app from the Home Screen also stops its reminders.

## Signing in on iPhone

- An installed app keeps its [website data apart from Safari](https://webkit.org/tracking-prevention/). Learners should expect to sign in again the first time.
- Email codes stay inside the app, so they are the expected fallback.
- Google sign-in leaves the site. iPhones open pages outside the app in an in-app browser, and neither the Apple nor the Clerk documentation says whether sign-in then returns to the app. If step 7 fails, tell learners to use an email code with the same address, and decide whether to hide Google in the installed iPhone app.
- Clerk ends a session after its [maximum lifetime, 7 days by default on new instances](https://clerk.com/docs/guides/secure/session-options). Check this setting in the Clerk dashboard if learners are signed out every week.

## How updates reach installed apps

- **The app itself:** there is no cache to clear. The service worker only shows reminders and never serves pages. Pages are served with `max-age=0, must-revalidate`, so the app gets the newest version when it next loads. An app left open in the background keeps the old version until it is closed and reopened.
- **Name, colors and icon:** Android Chrome [checks the manifest about once a day](https://web.dev/articles/manifest-updates) and can take a day or two to apply a change. On iPhone, expect to remove the app and add it again.
- Keep the address `/manifest.webmanifest` and the manifest `id` unchanged. Browsers use them to recognize the installed app.

## Changing the domain

An installed app belongs to the address it was installed from. After a move to a custom domain, learners need to remove the old app, install it again from the new address and sign in. Their progress is stored in their account, so it is kept. Tell learners before the move, and keep the old address redirecting to the new one.

The manifest uses relative addresses, so it needs no change. The Clerk and API domain settings do.

## Changing the manifest or icons

`pnpm build` fails if the manifest does not parse, its colors differ from the design tokens, or an icon is missing or the wrong size. A missing file would otherwise return the home page with a 200.

To check that a browser accepts the build, run this after `pnpm build`. It uses the installed Chrome:

```powershell
corepack pnpm --filter @unwash/web test:install-browser
```

The icons show the favicon's 字 in a writing grid, drawn with Noto Serif SC. The maskable icon keeps the character within the middle 80%, because Android crops the edges.
