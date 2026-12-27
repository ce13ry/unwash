# Test the release candidate by hand

The local preview runs this branch with real Clerk test sign-in, the approved `transit-v2` content and a database on your PC. It cannot reach the shared database.

## Start it

1. Start Docker Desktop, then run `docker compose up -d` from the repository root.
2. Run `corepack pnpm --filter @unwash/api dev:preview`.
3. Open [http://localhost:5173](http://localhost:5173). Stop the preview with Ctrl+C. Your progress stays in the local database.

To use another PostgreSQL 17 server on `127.0.0.1`, set `PREVIEW_DATABASE_URL` to its `postgres` connection first.

**Use a test email.** The preview and the live site share one Clerk test instance, so deleting an account here also deletes that sign-in on the live site. Sign up with an address like `yourname+clerk_test@example.com` and the code `424242`. [Clerk test emails](https://clerk.com/docs/guides/development/testing/test-emails-and-phones).

The preview follows the real calendar: one lesson a day, Monday to Saturday, in your time zone. For Sunday review, weekly flashcards and saved reports on any day, run `corepack pnpm --filter @unwash/web test:scenarios` and open [the scenario picker](http://127.0.0.1:5197/scenarios). It uses the earlier content and a pretend sign-in. With Docker it needs no other setup.

## Try these

- [ ] Sign up by email, sign out, and sign back in. Try Google with an account that is not used on the live site.
- [ ] Complete setup. Pick HSK 1 to 2 and five characters a day.
- [ ] Finish a lesson. Check the example words, the audio and the three reading sentences.
- [ ] Mark a character as Already Know, and mark one as unknown while reading.
- [ ] Reload partway through a lesson. It should resume in the same section.
- [ ] Change the daily number of characters in Settings and reload.
- [ ] Download your data. Then delete the test account last. The preview receives no Clerk webhook, so the account is blocked but its local data is not erased.
- [ ] Zoom to 200%, then complete a lesson using only the keyboard.
- [ ] Turn on Narrator with Ctrl+Windows+Enter. Listen for focus changes, card reveals, audio buttons and progress.

Record the browser, device and result for each problem.
