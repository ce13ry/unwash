# ADR-001: One Worker owns same-origin static assets and API routing

- **Status:** Superseded in part by [ADR-007](007-vercel-hosting.md). The Cloudflare Worker is replaced; one origin, `/api` routing, and JSON API errors still apply
- **Date:** 2026-12-21
- **Decision owner:** S01 contract pass
- **Required by:** S01 implementation
- **Affected authority:** `specs.md` Sections 2, 4, 8, and 9; `milestone.md` S01

## Context

S01 must prove a production-shaped static web-to-API request without creating separate services or CORS complexity. Cloudflare Workers static assets can selectively invoke Worker code before asset fallback.

## Decision

Use one Cloudflare Worker deployment and one origin. Hono owns top-level request routing. `GET /api/health` is a Hono route; tRPC's Fetch adapter is mounted at `/api/trpc`; static assets and SPA fallback own non-API paths. Configure both `/api` and `/api/*` to run the Worker first. API misses return JSON and never fall through to SPA HTML. Disable tRPC batching for S01 diagnostics.

## Options considered

| Option                                  | Advantages                                                      | Costs/risks                                           | Evidence                                                       |
| --------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| One Worker, selective API-first routing | Same origin, one deployable, no CORS, assets remain edge-served | Requires explicit bare `/api` rule and dispatch tests | Cloudflare static-assets routing docs; tRPC Fetch adapter docs |
| Separate static and API deployments     | Independent scaling/release                                     | CORS, more configuration and operational surface      | Contradicts the S01 minimum and modular-monolith direction     |
| Run Worker before every asset           | Simple rule                                                     | Adds needless Worker invocation/latency for assets    | Cloudflare documents selective patterns                        |

## Consequences

The browser calls relative API URLs. Native clients can later call the same HTTP surface by absolute URL. Hono stays limited to transport concerns; product procedures remain in tRPC. The implementation must test both `/api` and `/api/*` because Cloudflare pattern semantics differ for the bare path.

## Validation and acceptance evidence

- Tests, measurements, prototypes, or source links: <https://developers.cloudflare.com/workers/static-assets/binding/>; <https://trpc.io/docs/server/adapters>
- Acceptance reviewer and date: Authorized by the S01 contract pass, 2026-12-21; runtime proof remains due in S01 verification.
- Uncertainty that remains: Exact current configuration syntax is selected and pinned during implementation.

## Reversal or migration path

A later ADR may split deployments while preserving `/api` semantics. Clients must not depend on internal Hono mounting details.

## Follow-ups

- [ ] Link preview route evidence and API fallback tests.
- [ ] Link the S01 closeout record.
