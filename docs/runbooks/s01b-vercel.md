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

See the [S22 observability runbook](s22-observability.md) for private source map artifacts, optional telemetry settings, probes and incident response.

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

## Release security checks

The build sets browser response headers through the generated Build Output API routes. Use a real, environment-specific Clerk publishable key for an authorized hosted preview. Verify the CSP on the entry page and a deep link, then exercise email code, Google sign-in, sign-out, lesson audio and a protected API request. Check the browser console for blocked resources and verify the API response carries `Cache-Control: no-store`. Inline styles support the existing Clerk UI. The app serves pronunciation only from its HTTPS R2 media domain. [Vercel routing headers](https://vercel.com/docs/build-output-api/configuration#routes), [Clerk CSP guidance](https://clerk.com/docs/guides/secure/best-practices/csp-headers).

For the Clerk webhook, use the corresponding Clerk endpoint signing secret and subscribe to `user.created`, `user.updated` and `user.deleted`. Before enabling live deliveries, the release owner authorizes a Vercel Firewall rule for the exact path `/api/webhooks/clerk` and POST method. Use an IP-keyed fixed window, initially 120 requests per 60 seconds in Log mode. Review delivery bursts and retry behavior, then switch the action to 429 at the approved limit. Confirm a signed test delivery passes and that repeated delivery converges on the same local account state. Keep request bodies and secret values out of evidence. Vercel Hobby allows one rate-limit rule per project. Keep Clerk signature verification enabled independently of the firewall. [Vercel WAF rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), [Clerk webhook verification](https://clerk.com/docs/guides/development/webhooks/overview).

## Roll back

In the Vercel project, open **Deployments**, select an earlier working deployment, and roll back to it. This does not undo database changes. Until S01B is Done, the Cloudflare preview also remains available.
