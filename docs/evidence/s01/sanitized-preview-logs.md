# S01 Sanitized Preview Logs

- Capture date: 2026-12-23
- Worker: `unwash-s01-preview`
- Version: `3abddd82-3d7d-41db-9b9a-b43b6b514f7b`
- Edge location for counted requests: YVR
- Capture tools: Wrangler pretty tail and structured JSON tail

## Sanitization boundary

Cloudflare's structured tail includes inbound request headers. The temporary
raw file therefore contained authorization and cookie fields even though the
application did not log them. It was kept only under `C:\tmp`, never copied
into the repository, and deleted immediately after extracting this allowlist:

- timestamp;
- URL path only;
- HTTP status and invocation outcome;
- Worker CPU and Worker wall milliseconds; and
- Cloudflare colo.

The entire request-header object, query values other than the fixed malformed
fixture, `cf` metadata other than colo, and every Clerk/session value were
dropped. Exact-value scans found zero occurrences of the configured Clerk
server secret and zero occurrences of the Neon URL in both build artifacts and
the temporary trace.

## Counted protected requests

Five post-idle runs and five immediate warm reruns produced 20 protected Worker
invocations: ten `auth.me` and ten `diagnostic.database`. Every invocation was
HTTP `200` with Cloudflare outcome `ok`.

| Metric | Cold median (n=5) | Warm median (n=5) | Cold range | Warm range |
| --- | ---: | ---: | ---: | ---: |
| Identity browser wall | 207.6 ms | 36.5 ms | 140.7-346.2 ms | 29.1-68.4 ms |
| Identity Worker wall | 60 ms | 2 ms | 52-221 ms | 1-4 ms |
| Identity Worker CPU | 5 ms | 2 ms | 3-12 ms | 1-4 ms |
| Database-route browser wall | 751.6 ms | 94.9 ms | 343.0-966.1 ms | 65.4-97.6 ms |
| Database-route Worker wall | 708 ms | 50 ms | 295-804 ms | 19-56 ms |
| Database-route Worker CPU | 3 ms | 3 ms | 2-5 ms | 2-4 ms |

`Database-route browser wall` is the harness-observed protected fetch duration;
it is not a DB-only server timer. The individual observations and the exact
idle/warm labels are in `runtime-observations.csv`.

## Sanitized success and failure log shapes

Pretty-tail success entries contained method, fixed route, `Ok`, and timestamp
only. The two expected authentication failures emitted only bounded structured
application fields:

```json
{"code":"UNAUTHORIZED","path":"auth.me","requestId":"da703e82-9a11-4a98-8b8d-b9b38f29e6b5"}
{"code":"UNAUTHORIZED","path":"auth.me","requestId":"22f7f945-a010-4450-9f1e-3880da7043fb"}
```

The pretty-tail capture had zero mentions of `authorization`, `cookie`, or
`bearer`, and contained no subject, token, database URL, server secret, SQL,
provider payload, or stack trace.
