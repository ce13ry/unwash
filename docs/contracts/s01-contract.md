# Sprint S01 Contract — Technical Walking Skeleton

- **Sprint/pass:** S01 contract pass
- **Contract date:** 2026-12-21
- **Status:** Completed; S01 closed 2026-12-23. The text below is the contract as approved. The [Gate A review](../evidence/s01/gate-a-review.md) records the later user decisions on transaction proof, idempotency, and the database provider, which take precedence
- **Authorities:** `features.md`, `specs.md`, `milestone.md`, and ADRs 001–004

## Boundary

This contract defines the smallest production-shaped walking skeleton that a later S01 implementation pass may build. It does not create an application, choose final product schemas, provision infrastructure, or authorize S02.

The implementation pass is limited to a static diagnostic web shell, a Cloudflare Worker API, Clerk-compatible request authentication, and a disposable database probe. No onboarding, curriculum, lesson, practice, or durable user model belongs in S01.

## Assumptions frozen for S01

| ID  | Assumption                                                                                                           | Contract consequence                                                                                                                            | Validation point                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| A01 | One Cloudflare Worker deployment serves the compiled SPA assets and API on one origin.                               | API traffic uses relative `/api` URLs; no S01 CORS layer.                                                                                       | Browser smoke test and preview route inspection.                         |
| A02 | Hono owns top-level routing; tRPC is mounted below it.                                                               | Hono owns `/api/health`; tRPC owns `/api/trpc/*`; unmatched API paths never fall through to the SPA.                                            | API unit tests and preview requests.                                     |
| A03 | The client sends a short-lived Clerk session token as `Authorization: Bearer <token>`, including on the same origin. | Authentication is transport-explicit and reusable by a future native client; product identity never comes from request input.                   | Auth unit fixtures and isolated Clerk test identity.                     |
| A04 | S01 proves identity only, not a local product user.                                                                  | `auth.me` returns the verified Clerk subject and no email, profile, role, metadata, or client-supplied identifier.                              | Response snapshot and negative authorization cases.                      |
| A05 | Neon remains the candidate provider, not an accepted Gate A conclusion.                                              | Implement first with Drizzle plus Neon's HTTP serverless driver and a non-interactive transaction; retain a provider-neutral database boundary. | Transaction probe, latency/capacity evidence, and ADR-003 Gate A update. |
| A06 | S01 needs no final user-owned table.                                                                                 | The only allowed table is the disposable `s01_transaction_probe`; S02 must replace or remove it.                                                | Migration/diff inspection.                                               |
| A07 | Turborepo is unnecessary at current repository size.                                                                 | Use pnpm workspace commands directly. Reconsider only if the implementation records concrete task-ordering or caching friction.                 | S01 closeout note.                                                       |
| A08 | Local, preview, and production use distinct bindings; only local and preview are required to prove S01.              | No production deployment is authorized. Configuration fails closed when required server bindings are absent.                                    | Configuration tests and preview evidence.                                |

## HTTP and routing contract

| Route                             | Owner                              | Authentication    | Success contract                                            | Failure contract                                                                                                                             |
| --------------------------------- | ---------------------------------- | ----------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                 | Hono                               | Public            | `200`, JSON `{ "status": "ok" }`                            | `503` with the common non-tRPC error envelope only if the Worker itself is unhealthy; it does not query Postgres.                            |
| `/api/trpc/*`                     | tRPC Fetch adapter mounted by Hono | Per procedure     | Native tRPC transport plus the common error metadata below. | tRPC status/code semantics with stable application metadata.                                                                                 |
| `auth.me` query                   | tRPC protected procedure           | Required          | `{ "subject": "<verified Clerk sub>" }`                     | Missing, malformed, expired, wrong-issuer, wrong-signature, or disallowed-party credentials resolve to `UNAUTHORIZED`; never echo the token. |
| Any other `/api` or `/api/*` path | Hono                               | N/A               | None                                                        | `404` common non-tRPC error envelope; never SPA HTML.                                                                                        |
| Any non-API navigation path       | Static assets/SPA fallback         | Public shell only | Static asset or `index.html`.                               | Static asset behavior; no API error envelope.                                                                                                |

Cloudflare asset routing must include both `/api` and `/api/*` in `assets.run_worker_first`; `/api/*` alone does not cover the bare `/api` path. The tRPC endpoint is `/api/trpc` and batching is disabled for S01 so each diagnostic request has one identity, one request ID, and one evidence row.

## Authentication boundary

The API context calls Clerk's backend `authenticateRequest` equivalent with environment-specific `authorizedParties`. It accepts only a Clerk session token for S01. A successful verification produces an immutable context value:

```text
AuthContext = { subject: string }
```

The protected procedure reads only `AuthContext.subject`. It does not accept `userId`, `subject`, email, or role as procedure input. Failed verification is normalized to `UNAUTHORIZED`; logs may contain the failure category but never the credential, raw claims, or full authorization header.

Unit tests use an injected verifier/test double and the fixture cases in `docs/fixtures/s01/auth-cases.json`. Preview evidence uses a Clerk-supported isolated test identity or test token; fixture strings are not cryptographic test tokens and must never be accepted by production verification.

## Database and transaction probe contract

The candidate S01 runtime path is Drizzle with Neon's HTTP serverless driver. It is intentionally limited to single queries and non-interactive transactions. Application code must not depend on Neon-specific response fields outside the database adapter.

The disposable probe relation is limited to:

```text
s01_transaction_probe(
  probe_id uuid primary key,
  marker text not null unique,
  created_at timestamptz not null default now()
)
```

The probe has two scenarios because a failed non-interactive HTTP transaction does not return successful intermediate query results:

1. **Write/read:** a single non-interactive transaction inserts the commit-fixture marker and selects it in the following statement. The returned select result must contain exactly one row. The test then removes that exact marker in `finally`.
2. **Rollback:** a single non-interactive transaction inserts the rollback-fixture marker, then deliberately inserts the same unique marker under another probe ID. The test must observe the expected constraint failure, query outside the transaction, and prove that zero rows remain for the marker.

Rollback cleanup also runs in `finally` as defense in depth, uses only the exact fixture marker, and is not the evidence of rollback. The preview probe is test-only and cannot be exposed as an unauthenticated production route.

Neon may be accepted at Gate A only if the deployed Worker proves the transaction, cold/warm behavior is recorded, the early-scale envelope remains credible, and the comparison in ADR-003 has no newly discovered material disadvantage. Otherwise ADR-003 must be revised before broader implementation.

## Request ID, logs, and error contract

- The Worker generates one lowercase RFC 4122 UUIDv4 request ID per inbound request using runtime cryptography. Client-supplied IDs are ignored for canonical correlation.
- Every API response includes `x-request-id`. Structured logs use `requestId` and may separately record Cloudflare's `cf-ray` value as `edgeRequestId`.
- Logs may include route/procedure, method, status, duration, error code, and the verified subject only where needed. They must not include secrets, tokens, authorization headers, database URLs, or full Clerk claims.
- Production responses never include stack traces, internal exception messages, SQL, provider payloads, or configuration values.

Non-tRPC errors use:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "The requested API route was not found.",
    "requestId": "00000000-0000-4000-8000-000000000000"
  }
}
```

For tRPC failures, preserve the native tRPC envelope and add exactly these stable fields under its error `data`: `appCode` and `requestId`. S01 `appCode` values are `UNAUTHORIZED`, `NOT_FOUND`, `INVALID_REQUEST`, `DATABASE_UNAVAILABLE`, and `INTERNAL_ERROR`. Human-readable messages are not programmatic contracts.

## Environment contract

The later implementation may define exact binding names, but they must map to these classes:

| Class                                              | Visibility                       | Required in                                       |
| -------------------------------------------------- | -------------------------------- | ------------------------------------------------- |
| Clerk publishable key                              | Public client configuration      | Web build and API verification configuration      |
| Clerk secret key or supported JWT verification key | Server secret                    | Worker only                                       |
| Environment-specific allowed origins/parties       | Server configuration, non-secret | Worker only                                       |
| Database connection URL                            | Server secret                    | Worker and controlled migration/test process only |
| Deployment environment name                        | Public/non-secret enum           | Worker and diagnostic shell                       |

Startup/build validation must reject missing values and malformed URLs/keys without printing their values. Only explicitly public-prefixed values may enter the browser bundle. Fixture files contain placeholders only.

## Concrete acceptance tests

| ID    | Level                | Given / action                                                                                                                         | Required result                                                                                                          | S01 criterion                                       |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| AT-01 | Browser              | Open the preview at 320 CSS px and a desktop viewport.                                                                                 | Diagnostic shell loads with no horizontal overflow; it shows health/auth/database states only.                           | Static web app loads on narrow and desktop.         |
| AT-02 | API unit + preview   | `GET /api/health`.                                                                                                                     | `200`, exact body fixture, JSON content type, valid `x-request-id`; no database call.                                    | Public health succeeds.                             |
| AT-03 | API unit             | Call `auth.me` with each missing/invalid auth fixture.                                                                                 | Every case is rejected as `UNAUTHORIZED`; no verifier detail or token leaks.                                             | Missing/invalid authentication is consistent.       |
| AT-04 | API unit + preview   | Call `auth.me` using identity Alpha, while attempting to send identity Beta in input/header noise.                                     | Response contains Alpha's verified subject only; Beta and identity metadata are absent.                                  | Authenticated request returns only caller identity. |
| AT-05 | Database integration | Run the write/read/deliberate-failure probe.                                                                                           | The in-transaction read sees the write, the failure aborts the transaction, and the outside query finds zero rows.       | Transactional write/read/rollback succeeds.         |
| AT-06 | API unit             | Request `/api`, `/api/nope`, and a malformed tRPC request.                                                                             | API paths return JSON errors with request IDs, never SPA HTML; stable codes match the fixtures.                          | Routing/error contract.                             |
| AT-07 | Secret scan          | Build client output and capture sanitized logs from success/failure paths.                                                             | No fixture secret, auth header, token fragment, database URL, or stack trace appears.                                    | Secrets absent from client output/logs.             |
| AT-08 | CI evidence          | On an evidence-only branch/commit, introduce one known TypeScript error and one known failing unit assertion separately, then restore. | Required jobs fail for each injected fault and pass on the clean commit; no deliberate failure lands on the main change. | CI failure and recovery demonstrated.               |
| AT-09 | Preview observation  | Sample health, authenticated identity, and transaction probe after database suspension and again while warm.                           | Record Worker CPU/wall time, request count, database latency, sample size, region, timestamp, and errors.                | CPU/request and cold/warm evidence.                 |
| AT-10 | Configuration        | Omit each required server binding and inspect the client bundle.                                                                       | Validation fails closed with the variable name only; server values are absent from browser output.                       | Environment validation/no exposure.                 |

## Evidence plan

The S01 verification/closeout work must place sanitized artifacts under `docs/evidence/s01/`:

| Artifact                   | Minimum content                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `test-report.md`           | Commands, tool versions, AT-01 through AT-10 results, and links to raw CI/preview evidence where available.                       |
| `browser/`                 | Narrow and desktop screenshots plus browser/viewport metadata.                                                                    |
| `api-samples/`             | Sanitized health, unauthorized, authenticated identity, not-found, and malformed-request response samples including headers.      |
| `database-probe.md`        | Provider/region, driver/transport, schema revision, rollback assertions, cleanup result, and failure output with secrets removed. |
| `runtime-observations.csv` | Timestamp, route/procedure, cold/warm label, Worker CPU ms, wall ms, database ms, status, region, and notes for every sample.     |
| `secret-scan.md`           | Scan targets/pattern classes and a zero-leak result or remediation. Never store actual secret values as evidence.                 |
| `ci-failure-recovery.md`   | Links/IDs for the deliberate type and test failures and the restored passing run.                                                 |
| `provider-comparison.md`   | Neon/Supabase feature, transaction, free-limit, inactivity, portability, latency, and operational comparison current at Gate A.   |
| `gate-a-review.md`         | Acceptance result for every Gate A item, ADR-003 final status, unresolved risks, and explicit next authorized pass.               |

Measurements must distinguish Worker CPU time from wall/database wait time. Use at least five cold and five warm authenticated database samples from the same preview deployment; report individual values and median rather than presenting a single best case. Redact credentials, tokens, user metadata, host secrets, and connection strings before committing evidence.

## Readiness and blockers

S01 is ready for an implementation pass against this contract. The following are intentionally unresolved but do not block that pass:

- Neon versus Supabase remains a Gate A conclusion because runtime transaction and cold/warm evidence does not exist yet.
- Exact stable dependency versions must be selected from current releases when scaffolding is explicitly authorized and then pinned.
- Real preview credentials, provider projects, and a Clerk test identity must be supplied or authorized during implementation/verification; local test doubles cover only unit acceptance.

No S02 schema, design-system work, product UI, production deployment, or feature behavior is authorized by this document.

## Exact next permitted pass

The next permitted pass is **S01 platform implementation pass**. That single pass may scaffold the pnpm workspace and implement only the diagnostic web shell, Worker/Hono/tRPC routes, environment validation, Clerk verification adapter, disposable Neon/Drizzle transaction probe, direct pnpm CI tasks, and the automated tests defined here. It may not provision or deploy production, collect/declare Gate A evidence, perform the verification or closeout pass, create S02 schemas, or begin any product feature.

## Primary references checked for this contract

- Cloudflare static asset routing: <https://developers.cloudflare.com/workers/static-assets/binding/>
- Cloudflare Worker limits: <https://developers.cloudflare.com/workers/platform/limits/>
- Clerk request authentication: <https://clerk.com/docs/reference/backend/authenticate-request>
- Clerk authenticated requests: <https://clerk.com/docs/guides/development/making-requests>
- tRPC server adapters: <https://trpc.io/docs/server/adapters>
- Neon connection selection: <https://neon.com/docs/connect/choose-connection>
- Neon serverless transactions: <https://neon.com/docs/serverless/serverless-driver>
- Drizzle with Neon: <https://orm.drizzle.team/docs/connect-neon>
- Neon plans: <https://neon.com/docs/introduction/plans>
- Supabase pricing: <https://supabase.com/pricing>
