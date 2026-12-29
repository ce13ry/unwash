# Before a public launch

What is still open. Remove an item once it's done. The [checks from the first release](archive/evidence/p5-release-checklist.md) are archived.

**Current scope:** a small trial with at most 250 daily learners. The app does not enforce the limit, so control access through Clerk's sign-up settings. [Why 250](../specs.md#staying-free)

## Publish the Traditional course

- [ ] Upload its [release file](runbooks/s04-curriculum.md#upload-the-release-file) to R2
- [ ] Back up the database
- [ ] [Publish it](runbooks/s04-curriculum.md#publish-the-next-approved-release) with `--track mandarin-traditional`. This cannot be undone once learners start.
- [ ] Choose Traditional with a new account on the live site and open a lesson

## Test on the live site

- [ ] Create a new account, complete placement and finish a first lesson
- [ ] Sign in with an email code and with Google
- [ ] Confirm that a scheduled reminder run appears in Vercel's logs
- [ ] Resend a signed Clerk webhook and confirm nothing changes twice
- [ ] Turn on the [webhook rate limit](runbooks/s01b-vercel.md#release-security-checks)
- [ ] Confirm that lessons load from R2, with no `RELEASE_FILE_FALLBACK` in the logs
- [ ] Record real Vercel and Supabase usage

## Test on devices

- [ ] The [phone checklist](runbooks/installable-app.md#phone-checklist) and [reminder checks](runbooks/installable-app.md#reminder-checks), on iPhone and Android
- [ ] The full lesson flow in Safari on a Mac and in Firefox
- [ ] A screen reader: Narrator or NVDA, and VoiceOver
- [ ] 200% zoom and high-contrast mode

## Protect learner data

- [ ] Restore a real backup into a separate database
- [ ] Choose a backup schedule and a second place to keep copies
- [ ] Decide how often to run the [cleanup command](runbooks/s02-database.md#retention-maintenance)

## Decide

- [ ] When to move Clerk to production keys. This needs a domain you own, and learner records must be relinked before anyone signs in.
- [ ] Privacy wording, minimum age and learner regions
- [ ] Whether to turn on [error tracking and analytics](runbooks/s22-observability.md)
- [ ] Whether a busy day of 25 requests is acceptable against the target of 23
