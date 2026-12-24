# S02 database runbook

## Local development

Use a dedicated, disposable PostgreSQL 17 cluster on loopback. A native Windows installation works. If Docker is available, the existing Compose service listens on port 54329. These example credentials work only for the disposable service.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54329/unwash'
corepack pnpm --filter @unwash/api test
```

The tests create separate databases, run migrations, and drop only databases they created after closing connections. Use a dedicated cluster because roles are shared across its databases. CI provisions PostgreSQL 17 and requires the integration suite.

To migrate a separate empty development database, set `MIGRATION_DATABASE_URL` to its operator URL and run `corepack pnpm --filter @unwash/api db:apply`. Rerunning applies only pending files. To reset, create a fresh development database and replay history. Changes to an already applied migration go into a new file. Keep the Drizzle model and reviewed SQL in sync.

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

## Operation receipt cleanup

Before exposing mutations that write receipts, assign the cleanup cadence and monitor the oldest expired receipt. An authorized operator can prune up to 1,000 expired receipts per transaction. Repeat in separate transactions until the backlog clears. Use database time and leave live receipts available for replays.

```sql
WITH expired AS (
  SELECT user_id, operation_id
  FROM unwash.operation_idempotency
  WHERE expires_at <= statement_timestamp()
  ORDER BY expires_at, user_id, operation_id
  LIMIT 1000
  FOR UPDATE SKIP LOCKED
)
DELETE FROM unwash.operation_idempotency AS receipt
USING expired
WHERE receipt.user_id = expired.user_id
  AND receipt.operation_id = expired.operation_id;
```

## Encrypted Windows PC backups

Keep dated archives in one private encrypted folder outside the repo. Verify that the folder is encrypted before creating an archive. Take an archive before a shared migration and before a friend first signs in. Aim for a daily archive while friends can write, keep seven daily and four weekly recovery points, and catch up when the PC comes back online.

The S02 archive lives in `%LOCALAPPDATA%/Unwash/Backups`. Its `.dump.dpapi` format uses Windows current-user data protection. Use the same Windows account to decrypt the archive in memory and pass the resulting PostgreSQL archive to `pg_restore`. Verify the current application schema is included before friend access. [Windows data protection](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata).

1. Use PostgreSQL 17 client tools with a direct or session-pooler connection and `sslmode=verify-full`. Enter the connection details privately and supply the password through the prompt. Use `pg_dump --format=custom --schema=unwash --file <encrypted-folder/archive>` after S02. For the pre-S02 archive, use `--table=public.s01_transaction_probe` in place of the schema filter. Record the matching repo revision and password-free role setup instructions.
2. Review the exit code and verify readability with `pg_restore --list <archive>`. Record the last successful run. A missed run leaves the existing recovery points available. Losing the PC or its drive can remove all of them.
3. Rehearse restoring a synthetic archive to a fresh, isolated PostgreSQL 17 database. Provision role names separately. Use `pg_restore --exit-on-error --single-transaction --dbname <disposable-db> <archive>` with the loopback connection explicitly selected. Compare row counts, constraints, RLS and grants, migration history, and the read-only diagnostic. Record counts and timings without identities. Verify the first shared-project archive before inviting friends.
