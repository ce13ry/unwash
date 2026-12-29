# ADR-002: Verify Clerk session tokens at the API boundary

- **Status:** Accepted
- **Date:** 2026-12-21
- **Decision owner:** S01 contract pass
- **Required by:** S01 implementation
- **Affected authority:** `specs.md` Sections 4, 5, and 12; `milestone.md` S01

## Context

The future web and native clients need one authenticated HTTP boundary. S01 must prove identity without creating the S02/S05 local-user lifecycle or trusting a client-provided user identifier.

## Decision

The client sends a short-lived Clerk session token in the Bearer authorization header. The Worker uses Clerk's backend request authenticator with environment-specific `authorizedParties`. Successful verification contributes only `{ subject }` to procedure context. `auth.me` has no identity input and returns only that verified subject. All verification failures normalize to `UNAUTHORIZED` without logging tokens or raw claims.

Unit tests inject a verifier test double. Preview verification uses an isolated Clerk-supported test identity/token; symbolic fixtures are never production credentials.

## Options considered

| Option                                                  | Advantages                                            | Costs/risks                                          | Evidence                                                             |
| ------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------- |
| Explicit bearer session token plus backend verification | Same contract for web/native; explicit trust boundary | Client must obtain and attach token                  | Clerk request-authentication docs; `specs.md` request flow           |
| Same-origin cookie only                                 | Automatic for web                                     | Does not establish the future native bearer contract | Clerk supports it, but it is narrower than the accepted architecture |
| Decode claims without verification                      | Minimal code                                          | Identity spoofing; unacceptable                      | Rejected by authorization invariants                                 |

## Consequences

Clerk remains the proposed provider until S01/S05 evidence accepts it, but the verification boundary is fixed. Local user creation is explicitly deferred. Allowed parties must list only the current environment origins.

## Validation and acceptance evidence

- Tests, measurements, prototypes, or source links: <https://clerk.com/docs/reference/backend/authenticate-request>; <https://clerk.com/docs/guides/development/making-requests>
- Acceptance reviewer and date: Authorized by the S01 contract pass, 2026-12-21; isolated preview proof remains due.
- Uncertainty that remains: Exact stable Clerk SDK version and test-token mechanism at implementation time.

## Reversal or migration path

The verifier is an API-context adapter. A provider change replaces that adapter while keeping the internal verified-subject contract and authorization tests.

## Follow-ups

- [ ] Record missing, malformed, expired, signature, issuer, and allowed-party test results.
- [ ] Link the S01 closeout record.
