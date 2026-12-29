# S04 curriculum review and publication rehearsal

## Review the week

When two clips meet the same pronunciation and quality bar, prefer CC BY 2.0 France and favor the same speaker across the lesson. A CC BY-SA 4.0 recording is an acceptable fallback when a suitable preferred-license clip is unavailable. Keep each source's credit and license with the clip, and apply ShareAlike to any adapted fallback recording that is distributed.

Start the local review page using the command in the [authoring guide](../../curriculum/README.md). Select a track, pronunciation notation and day. The pronunciation section contains the two readings of 行, a neutral-tone case and the long-word layout check. Placement has its own view. All recordings includes supporting characters and groups shared readings by clip. Select Play to listen and use Recording source to see the credits.

For text, record corrections or approval per track. Confirm HSK coverage and readiness separately from rights clearance for repository and app use. For each distinct audio hash, listen to the exact local clip, then record approval for every intended use listed by kind and ID in that track. Set `review.status` to `approved` with the reviewer alias, UTC timestamp and uses. If the clip fails, set `rejected` with a reason and timestamp. Replace the selected asset with a different licensed file and retain the old hash and decision in private review evidence. Keep personal details and signed permissions in the private rights record.

## Verify the candidate

```powershell
corepack pnpm --filter @unwash/api curriculum:check mandarin-simplified s04-transit-v1 --media-dir ../../curriculum/media --require-approvals
```

Run for both tracks. Use a fresh output name for a machine report and collect the reviewed candidate hash, parent hash, compiler version and report hash. Supply the declared parent with `--parent <version>` for a later release. A candidate with any pending permission or audio check cannot be rehearsed through the publication entry point.

## Rehearse on disposable PostgreSQL

The integration suite uses PostgreSQL 17 and the existing guarded disposable database helper. It tests publication with separately constructed test approvals and test bytes. Use the repository PostgreSQL test setup and run `corepack pnpm --filter @unwash/api exec vitest run test/curriculum-publication.integration.test.ts`. The suite covers rollback, safe retry, historical reads, selection rollback, old metadata rows, and runtime access.

The operator rehearsal CLI targets an explicit loopback database named `unwash_s04_<32 lowercase hex digits>`. Mark only that database with `ALTER DATABASE <db> SET unwash.s04_rehearsal = 'on'`, connect with the local PostgreSQL operator, and apply the numbered migrations using the [existing migration workflow](s02-database.md). Set `S04_REHEARSAL_DATABASE_URL` in the operator shell. Keep the URL and approval evidence outside the repository.

Pass `--approval <file>` and `--media-dir <path>` to `curriculum:rehearse <track> <version>`. The review record has `reviewer`, `reviewedAt`, `compilerVersion`, `candidateHash`, `reportHash`, `parentHash`, `expectedActiveReleaseId` and `activate`. Use JSON null for the first parent or absent pointer. The command verifies all bytes before acquiring the track lock and returns a committed receipt. A matching replay returns the previous receipt without moving the active pointer.

## Upload the release file

The hosted API loads lesson content from R2 ([ADR-020](../decisions/020-release-content-on-r2.md)). After adding a release to `apps/api/scripts/curriculum/published.ts`, build its file and upload it before publishing. The build prints each key. Wrangler must be signed in to the Cloudflare account.

```powershell
corepack pnpm --filter @unwash/api curriculum:release-files --out <folder outside the repository>
npx wrangler@4 r2 object put "unwash-audio/<key>" --file "<folder>/<key>" --remote --content-type application/octet-stream --cache-control "public, max-age=31536000, immutable"
corepack pnpm --filter @unwash/api curriculum:release-files --check
```

The check downloads every approved release and compares it with its content hash. Do not delete files of older releases. If the hosted logs show `RELEASE_FILE_FALLBACK`, run the check. Lessons keep working from the database copy, but each server start then uses about 9.4 MB of the monthly Supabase egress.

## Publish the next approved release

With separate authorization and a fresh backup, set `MIGRATION_DATABASE_URL` privately as in the [database runbook](s02-database.md#shared-supabase-rollout). The first command only reports the live release and the next one. The second switches to it. Releases go live one at a time in the order of `apps/api/scripts/curriculum/published.ts`, so run it once for `transit-v2` and again for `hsk-1-6-v1`. Deploy the matching app and upload the new clips to R2 before `hsk-1-6-v1`. Add `--undo` to go back one release. All four later releases were published on 2026-12-27, and `hsk-1-6-v3` is live.

```powershell
corepack pnpm --filter @unwash/api curriculum:publish --project-ref <unwash-project-ref>
corepack pnpm --filter @unwash/api curriculum:publish --project-ref <unwash-project-ref> --confirm-publication
```

Both commands work on Simplified unless you add `--track mandarin-traditional`. The first Traditional release makes that track available to new learners, and `--undo` cannot withdraw it.

Lessons already assigned keep their original release. New lessons use the new one.

## R2 delivery and Gate B

Actual media hosting needs a separately authorized R2 Standard custom-domain rehearsal. Verify the approved media SHA-256 across local and delivered bytes, its MIME and range responses, and the cache behavior. Inventory every historical reference before deleting an object. Record observed writes, reads, cache behavior and storage against the expected allowance, and retain the credits and license text for distribution. Review the evidence alongside cross-platform font fallback and actual listening decisions before making the Gate B decision. [R2 proposal](../decisions/017-s04-pronunciation-delivery.md).
