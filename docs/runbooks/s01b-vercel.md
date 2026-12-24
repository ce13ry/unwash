# S01B Vercel Runbook

This runbook replaces the Worker, Hyperdrive, and rollback sections of the [S01A runbook](s01a-supabase.md). The S01A steps for the local database, migrations, and a paused Supabase project still apply. This document does not authorize a deployment.

## Run locally

For migration and database login instructions after S02, use the [S02 database runbook](s02-database.md).

1. Start the local database and apply migrations, as described in the S01A runbook.
2. Copy `apps/api/.env.example` to `apps/api/.env.local` and enter the Clerk test keys.
3. Start the API and the web app in separate terminals:

```powershell
corepack pnpm --filter @unwash/api dev
corepack pnpm --filter @unwash/web dev
```

## Check the deployable build

`corepack pnpm build` writes the deployable site to `.vercel/output`, then starts the bundled API and checks its routes. It needs `VITE_APP_ENV` and `VITE_CLERK_PUBLISHABLE_KEY`, from the shell or `apps/web/.env.local`.

## Create the Vercel project

Merge the implementation to `main` first. Importing the repository deploys `main` immediately.

1. In Vercel, import the GitHub repository. Keep the root directory at the repository root.
2. Before selecting **Deploy**, add these values for the **Production** environment only:

| Name | Value |
| --- | --- |
| `APP_ENV`, `VITE_APP_ENV` | `preview` |
| `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` | Clerk test publishable key |
| `CLERK_SECRET_KEY` | Clerk test secret key |
| `CLERK_AUTHORIZED_PARTIES` | The site's exact address, such as `https://<project>.vercel.app`, with no final slash |
| `DATABASE_URL` | Supabase **transaction pooler** string (port 6543) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |

3. Deploy, then confirm the real address. If it differs from `CLERK_AUTHORIZED_PARTIES`, correct the value and redeploy.

Never put secret values in chat, an issue, or evidence.

## Update the site

Merging to `main` deploys automatically. Other branches do not deploy. Deployment does not change the database, so apply any new migration before merging the code that needs it.

## Roll back

In the Vercel project, open **Deployments**, select an earlier working deployment, and roll back to it. This does not undo database changes. Until S01B is Done, the Cloudflare preview also remains available.
