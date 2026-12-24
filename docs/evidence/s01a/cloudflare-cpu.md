# S01A Cloudflare CPU Results

**Result:** Supabase through Hyperdrive worked for every recorded request, but the S01A rule of 10 ms CPU or less for every database request was not met.

Raw samples: [cloudflare-samples.csv](cloudflare-samples.csv). They contain signed-in requests only, recorded on 2026-12-23 (Pacific) with `wrangler tail`. All 103 returned 200 with outcome `ok`.

| Round | Worker version | Route | After 5+ idle minutes: CPU ms | Other requests: count, median, max CPU ms |
| --- | --- | --- | --- | --- |
| 1 | `1b8efee5` | `diagnostic.database` | 12, 16 | 28, 3, 7 |
| 1 | `1b8efee5` | `auth.me` | 6, 10 | 32, 1, 7 |
| 2 | `94f5b019` | `diagnostic.database` | 11, 4, 4, 4, 9 | 13, 5, 9 |
| 2 | `94f5b019` | `auth.me` | 8, 10, 3, 3, 5 | 16, 3, 13 |

Round 2 added a startup warm-up that runs the Clerk, tRPC, Drizzle, and `pg` code once before the first request. In a local Node profile it cut the first database request from about 38 ms to about 18 ms. The profile found no single expensive library.

## Limits of this evidence

- Round 1 has only two post-idle pairs, so the improvement is an indication, not a measured rate.
- The recorder missed some requests. The longest run of consecutive database checks it captured was 22 of 25 in round 1 and 9 in round 2.
- The round 2 code was deployed from an uncommitted working tree.
- "Post-idle" does not mean a confirmed cold start.

This result led to [ADR-007](../../decisions/007-vercel-hosting.md).
