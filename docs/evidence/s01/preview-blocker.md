# S01 Preview Deployment Record

## Resolved blocker

The original `workers.dev` TLS blocker was cleared on 2026-12-23 after the
account-level subdomain was registered. The assigned non-production hostname
now serves HTTPS successfully:

`https://unwash-s01-preview.unwash-api.workers.dev`

The previously deployed version was
`6d6d447a-3889-43e1-877a-6ab040d26c12`. It is retained here only as the
historical version associated with the blocker.

## Verification-continuation deployment

The preview web bundle was rebuilt with `VITE_APP_ENV=preview` and the existing
Clerk test publishable key, then deployed with Wrangler's explicit `preview`
environment. Existing encrypted Clerk and Neon bindings were preserved; no
secret value was printed or stored in evidence.

- Worker: `unwash-s01-preview`
- Version: `3abddd82-3d7d-41db-9b9a-b43b6b514f7b`
- Worker startup time reported by Wrangler: `128 ms`
- `APP_ENV`: `preview`
- Allowed party: the assigned HTTPS preview origin

Post-deployment health returned `200`, JSON `{ "status": "ok" }`, and a valid
UUIDv4 `x-request-id`. The preview-only Clerk harness loaded at
`/__s01/verify`, retained a browser-originated test session, and completed the
protected identity and database checks.

No production deployment, custom domain, Gate A decision, S01 closeout, or S02
work was performed.
