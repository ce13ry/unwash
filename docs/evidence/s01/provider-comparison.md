# S01 Provider Comparison

The user chose Supabase at S01 closeout; see
[ADR-005](../../decisions/005-supabase-migration.md).

Current official documentation checked on 2026-12-23:

| Dimension | Neon candidate | Supabase alternative |
| --- | --- | --- |
| Worker transaction fit | Pinned Neon HTTP driver passed S01's live non-interactive write/read/rollback probe. | PostgreSQL portability remains viable, but the S01 probe was not implemented against Supabase. |
| Free database storage | 1 GB per project; 20 GB account total. | 500 MB per project. |
| Free active projects/branches | 100 projects and 10 branches per project. | 2 active free projects. |
| Inactivity behavior | Free compute scales to zero after 5 minutes; cannot be disabled. | Free projects with low activity may pause after 7 days. |
| Free compute/network envelope | 100 CU-hours and 5 GB public network transfer per project per month. | Shared CPU and 500 MB RAM, 5 GB egress, and no published compute-hour limit. |
| Free backups | 1 manual snapshot. | No automatic backups. |
| Lowest paid plan | Launch: no minimum, $0.106 per CU-hour, $0.35 per GB-month. | Pro: from $25 per month. |
| Portability | Standard PostgreSQL schema and migrations; Neon construction is isolated in the adapter. | Standard PostgreSQL; migration path remains credible. |
| Measured preview latency | Five authenticated database-route samples after >5 minutes idle had a 751.6 ms browser-wall median and 708 ms Worker-wall median; five immediate warm samples had 94.9 ms and 50 ms medians. Worker CPU median was 3 ms in both groups. | Not measured. |
| Operational fit for S01 | Promising based on the passing live probe and direct HTTP Worker transport. | Broader bundled platform is not needed by S01. |

Official sources:

- https://neon.com/docs/introduction/plans
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/kb/faqs/platform/database-only-cost
- https://supabase.com/pricing
- https://neon.com/pricing
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/workers/platform/limits/

The deployed diagnostic is a read-only access check; the controlled integration
suite separately proves the non-interactive write/read/rollback transaction.
Supabase was compared from its documentation only; S01A must test it.
