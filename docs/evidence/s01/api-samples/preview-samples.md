# Sanitized preview API samples

Captured from non-production version
`3abddd82-3d7d-41db-9b9a-b43b6b514f7b` on 2026-12-23. Request IDs are
non-secret correlation identifiers. No authorization value, cookie, Clerk
subject, database location, or connection value is stored here.

## Health

```http
HTTP/1.1 200 OK
Content-Type: application/json
x-request-id: fd28ae10-9590-498c-b9be-6da28761a261

{"status":"ok"}
```

## Missing authentication

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
x-request-id: da703e82-9a11-4a98-8b8d-b9b38f29e6b5

{"error":{"message":"UNAUTHORIZED","code":-32001,"data":{"code":"UNAUTHORIZED","httpStatus":401,"path":"auth.me","appCode":"UNAUTHORIZED","requestId":"da703e82-9a11-4a98-8b8d-b9b38f29e6b5"}}}
```

## Not found

```http
HTTP/1.1 404 Not Found
Content-Type: application/json
x-request-id: b11c122a-b696-4dd6-bee5-9d58af03aa11

{"error":{"code":"NOT_FOUND","message":"The requested API route was not found.","requestId":"b11c122a-b696-4dd6-bee5-9d58af03aa11"}}
```

## Malformed unauthenticated request

Authentication failed before input parsing, so the deployed protected route
correctly returned the same bounded unauthorized envelope rather than parser,
stack, or verifier details.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
x-request-id: 22f7f945-a010-4450-9f1e-3880da7043fb
```

## Authenticated identity and database access

The preview-only browser harness obtained a fresh Clerk session token for each
request and sent an untrusted `x-user-id` noise value alongside it. The
authenticated `auth.me` response passed the harness's verified-subject schema
check, and `diagnostic.database` returned `{ "status": "ok" }`. The subject and
session token were intentionally not rendered, copied, logged, or retained.

Cloudflare's structured invocation traces recorded `200`/`ok` for every
counted identity and database request. Individual CPU, Worker wall, and browser
wall measurements are retained in `../runtime-observations.csv`.
