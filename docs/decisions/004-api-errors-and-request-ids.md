# ADR-004: Server-owned request IDs and bounded API errors

- **Status:** Accepted
- **Date:** 2026-12-21
- **Decision owner:** S01 contract pass
- **Required by:** S01 implementation
- **Affected authority:** `specs.md` Sections 8, 12, and 13; `milestone.md` S01

## Context

S01 requires consistent authentication failures, safe logs, and evidence that can correlate browser, Worker, and database observations. Transport errors must not expose provider details or force clients to parse messages.

## Decision

Generate one server-owned lowercase UUIDv4 for every API request and return it as `x-request-id`. Ignore client-provided IDs as canonical identifiers; record Cloudflare `cf-ray` separately when present. Non-tRPC routes use `{ error: { code, message, requestId } }`. tRPC retains its native envelope and adds stable `appCode` and `requestId` fields to error data. Production responses and logs exclude secrets, tokens, SQL, stack traces, and raw provider errors.

## Options considered

| Option                              | Advantages                                                     | Costs/risks                                | Evidence                                                          |
| ----------------------------------- | -------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| Server UUIDv4 plus optional edge ID | Runtime-native, unguessable, consistent locally and in preview | Two correlation values may exist           | Cloudflare exposes invocation metadata; Web Crypto supplies UUIDs |
| Trust inbound request ID            | Preserves upstream correlation                                 | Spoofing/log collision                     | Rejected for canonical use                                        |
| Use only `cf-ray`                   | No generation                                                  | Not portable to local tests or other hosts | Rejected as sole identifier                                       |

## Consequences

Tests can validate one format across transports. Client behavior keys off stable codes, not messages. Error normalization must happen at the Hono/tRPC boundary, and sanitized internal causes remain observable only through controlled logs.

## Validation and acceptance evidence

- Tests, measurements, prototypes, or source links: `docs/contracts/s01-contract.md`; <https://developers.cloudflare.com/workers/observability/logs/>
- Acceptance reviewer and date: Authorized by the S01 contract pass, 2026-12-21; runtime evidence remains due.
- Uncertainty that remains: None material to S01 implementation.

## Reversal or migration path

A later tracing standard may add `traceparent`; retain `x-request-id` through a compatibility window and record the migration in a new ADR.

## Follow-ups

- [ ] Snapshot all S01 error cases and verify redaction.
- [ ] Link the S01 closeout record.
