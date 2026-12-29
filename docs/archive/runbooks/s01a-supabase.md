# S01A Supabase Runbook

This runbook covers local database work and the preview database for S01A. It replaces the database steps in the [S01 runbook](s01-platform.md). It does not authorize a deployment.

## Local database

For the current workflow after S02, use the [S02 database runbook](../../runbooks/s02-database.md). The commands below describe the S01A setup.

The local database runs in Docker. Its credentials are fixed, public, and work only on your computer.

```powershell
docker compose up -d --wait
$env:DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:54329/unwash'
corepack pnpm --filter @unwash/api db:apply
corepack pnpm check
```

`db:apply` expects a blank database. To start again, delete the container and its data with `docker compose down -v`, then repeat the steps.

Without `DATABASE_URL`, the integration tests are skipped. CI always runs them.

## Local Worker

Wrangler reads the local connection string from the shell, not from `.dev.vars`:

```powershell
$env:CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE='postgresql://postgres:postgres@127.0.0.1:54329/unwash'
corepack pnpm --filter @unwash/api dev
```

## Supabase preview database

Use these steps only in a pass that authorizes changes to Supabase.

1. In the Supabase dashboard, select **Connect** and copy the direct connection string. If your network has no IPv6, copy the session pooler string.
2. Download the root certificate from the database settings page to a folder outside the repository.
3. Set `DATABASE_URL` in your shell. Add `?sslmode=verify-full&sslrootcert=<path to certificate>` to the string. Do not use `sslmode=no-verify`.
4. Run `corepack pnpm --filter @unwash/api db:apply`, then `corepack pnpm --filter @unwash/api test`.
5. Close the shell so the password does not stay in memory.

Never commit the string or paste it into chat, an issue, or evidence.

## Paused project

Supabase may pause a free project after about a week of low activity. Protected database checks then return `DATABASE_UNAVAILABLE`; the public health route still works. To recover, open the project in the Supabase dashboard, select **Resume project**, and wait until its status is healthy.

## Roll back the preview

The last Neon-backed preview version is `3abddd82-3d7d-41db-9b9a-b43b6b514f7b`. Keep its `DATABASE_URL` secret and the Neon project until S01A acceptance tests AT-01 to AT-05 pass. After that, removing the secret completes AT-06.
