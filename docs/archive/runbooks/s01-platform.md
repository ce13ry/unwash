# S01 Platform Runbook

This runbook covers local implementation tasks for Sprint S01 only. It does not authorize preview deployment, production deployment, Gate A, closeout, or S02.

> Hosting and local API setup changed in S01B. Use the [S01B Vercel runbook](../../runbooks/s01b-vercel.md) for those steps.

## Prerequisites

- Node.js 24, matching `.nvmrc` and `package.json#engines`.
- Corepack enabled; the repository pins pnpm in `package.json#packageManager`.
- A copy of `apps/web/.env.example` with public local values.
- A copy of `apps/api/.dev.vars.example` named `.dev.vars`, populated through an approved secret channel. Never commit `.dev.vars`.
- A development database with `apps/api/drizzle/0000_s01_transaction_probe.sql` applied when running the real transaction probe.

## Local commands

```powershell
corepack pnpm install --frozen-lockfile
$env:VITE_APP_ENV='local'
$env:VITE_CLERK_PUBLISHABLE_KEY='pk_test_replace_me'
corepack pnpm check
```

For separate local processes:

```powershell
corepack pnpm --filter @unwash/api dev
corepack pnpm --filter @unwash/web dev
```

Vite proxies `/api` to the local Worker on port 8787. The Worker configuration routes both `/api` and `/api/*` before the SPA asset fallback.

## Database probe

The transaction probe was retired in S02. See the [S02 database runbook](../../runbooks/s02-database.md) for current checks.

The integration test is skipped unless `DATABASE_URL` is present. In the later S01 verification pass, apply the disposable migration to an isolated development/preview database and run:

```powershell
$env:DATABASE_URL='<approved development connection>'
corepack pnpm --filter @unwash/api test
```

The test writes only the exact fixture markers, proves rollback, and removes those markers in `finally`. It must not target a production database.

## Preview boundary

The implementation includes a dry-run Worker build only. A later explicitly authorized verification pass must supply preview Clerk, Neon, and Cloudflare access, set environment-specific allowed parties, deploy the preview, and collect the evidence listed in `docs/contracts/s01-contract.md`. Do not use production credentials or deploy to production for S01.

The preview build also exposes the isolated Clerk verification harness at
`/__s01/verify`. The route is selected only when `VITE_APP_ENV=preview`; local
and production builds render the ordinary diagnostic shell at that path. The
harness uses Clerk's hosted sign-in component, keeps the short-lived session
token in browser memory, and sends a freshly obtained bearer token to each S01
protected diagnostic. It does not display or log the token or verified subject,
and it is not the S05 product sign-in flow.
