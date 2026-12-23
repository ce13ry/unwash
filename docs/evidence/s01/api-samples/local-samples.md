# Sanitized local API samples

Captured on 2026-12-23. Request IDs are non-secret correlation identifiers.

## Health

```http
HTTP/1.1 200 OK
Content-Type: application/json
x-request-id: 485854d3-56b4-46a7-a2f3-39ae72bd42f5

{"status":"ok"}
```

## Missing authentication

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json
x-request-id: f3a59766-225e-4a52-83dd-0b678e7af907

{"error":{"message":"UNAUTHORIZED","code":-32001,"data":{"code":"UNAUTHORIZED","httpStatus":401,"path":"auth.me","appCode":"UNAUTHORIZED","requestId":"f3a59766-225e-4a52-83dd-0b678e7af907"}}}
```

## Not found retest

The focused unmatched-route regression was rerun after the implementation fix:

```text
Test file: apps/api/test/app.test.ts
Test: returns JSON for unmatched API paths
Result: 1 passed; 5 unrelated tests skipped by the focused filter
```

For both `/api` and `/api/nope`, the test verifies `404`, JSON content type, no SPA HTML, exactly one request-ID generation, and equality between the `x-request-id` response header and `error.requestId` in the JSON body.

The authenticated identity and preview samples remain blocked.
