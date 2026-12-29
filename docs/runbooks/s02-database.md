# Database runbook

## Local development

Use a dedicated, disposable PostgreSQL 17 cluster on loopback. A native Windows installation works. If Docker is available, the existing Compose service listens on port 54329. These example credentials work only for the disposable service.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54329/unwash'
corepack pnpm --filter @unwash/api test
```

The tests create separate databases, run migrations, and drop only databases they created after closing connections. Use a dedicated cluster because roles are shared across its databases. CI provisions PostgreSQL 17 and requires the integration suite.

To migrate a separate empty development database, set `MIGRATION_DATABASE_URL` to its operator URL and run `corepack pnpm --filter @unwash/api db:apply`. Rerunning applies only pending files. To reset, create a fresh development database and replay history. Changes to an already applied migration go into a new file. Keep the Drizzle model and reviewed SQL in sync.

## Manual test scenarios

With disposable PostgreSQL running, start the scenario picker from the repository root:

```powershell
corepack pnpm --filter @unwash/web test:scenarios
```

Open [local test scenarios](http://127.0.0.1:5197/scenarios). Choose fresh onboarding or weekly flashcards. Each selection creates its own test account. The flashcards scenario uses a fixed Sunday and the same reviewed curriculum as the browser tests. Use your browser's Back button to return to the menu.

The picker defaults to the Compose database on port 54329. Set `TEST_DATABASE_URL` first to use another disposable loopback PostgreSQL 17 cluster. The picker uses test sign-in and a temporary database. Stop it with Ctrl+C.

## Shared Supabase rollout

The operator needs separate authorization for the specific Supabase project and for any Vercel changes.

1. Confirm the Unwash project reference and match it to the database connection. Verify that the serving and rollback builds use the table-independent `SELECT 1` check. Confirm that the application schema is outside the Data API's exposed schemas. Confirm operator role capabilities. Take and verify a backup.
2. Privately set `MIGRATION_DATABASE_URL` to the `postgres` operator's direct connection or shared **session** pooler URL on port 5432. The runner verifies the Supabase certificate and project reference. Use a URL without query options.
3. Review the record that 0000–0002 ran on this project. Then explicitly baseline them and apply the new migrations. If the legacy catalog differs, stop and reconcile it. On subsequent runs omit `--baseline`.

   ```powershell
   corepack pnpm --filter @unwash/api db:apply --baseline --project-ref <unwash-project-ref> --confirm-rollout
   ```

4. Verify schema ownership and RLS, the absence of the probe, and the API and public roles' effective privileges. Audit defaults by creating role and object type, including global routine defaults and inherited access. Provision the `unwash_api` password privately, for example with the interactive `psql` command `\password unwash_api`. Keep URLs and passwords out of logs, history, and evidence.
5. Verify the limited login through the transaction pooler on port 6543 using `unwash_api.<unwash-project-ref>` and verified TLS. With authorization, update `DATABASE_URL` in Vercel, deploy the compatible current build, and check the signed-in read-only diagnostic. The user merges dependent code after those checks and green CI. Clear operator connection details from the shell.
6. For rollback, deploy compatible code with the limited login and keep the expanded schema. Verify the rollback build's environment before promotion. Correct a committed schema change with a forward migration. A restore of shared learner data requires its own approval and coordination with app writes.

## Paused project

Supabase can pause a free project after about a week of low activity. Database requests then fail with `DATABASE_UNAVAILABLE`, while `/api/health` still works. Open the project in the Supabase dashboard, select **Resume project**, and wait until its status is healthy.

## Retention maintenance

Apply migration `0023` before enabling recurring cleanup. The project owner is accountable for the cadence and may assign an authorized database operator to run it. Start with a daily pass and record the oldest eligible timestamp, rows removed per table, and the remaining backlog. Confirm the assignment and cadence before enabling the live routine.

From the repository root, use the operator connection variable and project reference described in the shared rollout section. The default command previews up to 1,000 eligible rows per table using database time. After authorization, apply a pass and preview again. Repeat while eligible rows remain. Rows locked by another transaction stay eligible for a later pass.

```powershell
corepack pnpm --filter @unwash/api db:retention --project-ref <unwash-project-ref>
corepack pnpm --filter @unwash/api db:retention --project-ref <unwash-project-ref> --apply --confirm-rollout
```

The `daily-reminder` schedule already clears past flashcard answers every 15 minutes. If the hosted logs show `PAST_ANSWERS_NOT_CLEARED`, this command clears them too.

Each table runs in a separate transaction. A failed pass can leave earlier batches committed. Preview before retrying. Pruning removes expired 48-hour operation receipts and practice attempts and decisions from before each learner's current week (Monday, in their timezone), including for inactive learners. It compacts assignment and completion events older than 90 days for completed lessons. Durable learning events, saved weekly reports, and events of unfinished lessons remain available. Track PostgreSQL database size and table growth separately from deletion counts. PostgreSQL can reuse freed space after vacuuming, and allocated size can stay high after a successful cleanup. See [Staying free](../../specs.md#staying-free) for the limits to watch. An older [capacity report](../archive/evidence/p5-capacity.md) shows how they were measured.

The [capacity rehearsal](../../apps/api/test/capacity.rehearsal.ts) exercises Hono and PostgreSQL on synthetic learners. To repeat it locally, set `TEST_DATABASE_URL` as above and run `corepack pnpm --filter @unwash/api db:rehearse-capacity`. It creates and drops its own database.

## Encrypted Windows PC backups

Keep dated archives in one private encrypted folder outside the repo. Verify that the folder is encrypted before creating an archive. Take an archive before a shared migration and before a friend first signs in. Aim for a daily archive while friends can write, keep seven daily and four weekly recovery points, and catch up when the PC comes back online.

The S02 archive lives in `%LOCALAPPDATA%/Unwash/Backups`. Its `.dump.dpapi` format uses Windows current-user data protection. Use the same Windows account to decrypt the archive in memory and pass the resulting PostgreSQL archive to `pg_restore`. Verify the current application schema is included before friend access. [Windows data protection](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata).

1. Use PostgreSQL 17 client tools with a direct or session-pooler connection and `sslmode=verify-full`. Enter the connection details privately and supply the password through the prompt. Use `pg_dump --format=custom --schema=unwash --file <encrypted-folder/archive>` after S02. For the pre-S02 archive, use `--table=public.s01_transaction_probe` in place of the schema filter. Record the matching repo revision and password-free role setup instructions.
2. Review the exit code and verify readability with `pg_restore --list <archive>`. Record the last successful run. A missed run leaves the existing recovery points available. Losing the PC or its drive can remove all of them.
3. Rehearse restoring a synthetic archive to a fresh, isolated PostgreSQL 17 database. Provision role names separately. Use `pg_restore --exit-on-error --single-transaction --dbname <disposable-db> <archive>` with the loopback connection explicitly selected. Compare row counts, constraints, RLS and grants, migration history, and the read-only diagnostic. Record counts and timings without identities. Verify the first shared-project archive before inviting friends.

### Rehearse the current schema

Start two disposable PostgreSQL 17 clusters on different loopback ports. Install the PostgreSQL 17 client tools or set `PG_RESTORE_BIN` to the directory containing `pg_dump` and `pg_restore`. Run from the repository root with the disposable administrator connection for each cluster.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:54329/postgres'
$env:TEST_RESTORE_DATABASE_URL = 'postgresql://postgres@127.0.0.1:54330/postgres'
corepack pnpm --filter @unwash/api db:rehearse-restore
```

The rehearsal creates fresh databases, populates synthetic data, verifies the custom-format archive, and restores into the second cluster. On Windows it protects the archive with current-user DPAPI and reads it back into memory before restore. It reports counts and timings, then removes the temporary archive and databases it created.

Provision the password-free role definitions before a restore. The owner and publisher roles use `NOLOGIN NOINHERIT`. The API role uses `LOGIN NOINHERIT` and only its explicit grants. An authorized operator provisions the API password separately. Restore owner and object grants with the archive. Reapply the database-wide default that revokes public execution on future routines owned by `unwash_owner`. Run this statement in the restored database as the owner or operator before running later migrations.

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE unwash_owner
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
```

Verify existing routine privileges and role grants separately from these defaults. Then reconcile deletions before enabling traffic. [PostgreSQL schema-filtered dumps](https://www.postgresql.org/docs/17/app-pgdump.html), [single-transaction restores](https://www.postgresql.org/docs/17/app-pgrestore.html).

## Account erasure and restored backups

Keep the seven-daily and four-weekly encrypted backup rotation. Expire superseded recovery points on that schedule. A prior archive can still contain learning data erased from the live database.

Keep a restored database isolated from web traffic and provider webhooks until deletion reconciliation passes. Apply migration `0022` in the isolated restore if it is missing. Reconcile the restored Clerk subjects privately against the latest authoritative account deletion markers and the matching Clerk instance. Confirm provider absence for a restored account that has no current marker. If the authoritative state is unavailable or uncertain, keep the restore isolated.

- Reapply pending local blocks, preserving their original recorded times. Resume provider deletion through the authorized operator path. Keep these accounts inaccessible while awaiting provider confirmation.
- Reapply confirmed deletions in a transaction per account. Under the owner role, match the exact Clerk subject, set `deleted_at` to the recorded block time if available, and call `unwash.purge_deleted_account(text)` after confirming the provider deletion. Use a current database timestamp if Clerk confirms removal and the original time is unavailable. Where the marker itself is absent from the restore, carry it over from a newer trusted record. The purge retains the terminal marker and cascades the associated product rows.
- Compare pending and complete marker counts privately and confirm erased subjects cannot sign in or export their restored records. Verify zero remaining rows connected to completed markers. Record counts only. Coordinate recovery with live writes before making the restored database the serving database.

If Clerk deletion succeeds but local erasure remains pending, retry the signed `user.deleted` delivery. The operator can reconcile a confirmed deletion with the same procedure when a delivery cannot be retried. Migration `0022` preserves older blocked accounts. Reconcile them with Clerk before launch to distinguish confirmed deletion from pending work.
