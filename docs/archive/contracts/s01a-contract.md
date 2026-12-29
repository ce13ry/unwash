# Sprint S01A Contract — Supabase Migration

- **Sprint/pass:** S01A contract pass
- **Contract date:** 2026-12-23
- **Status:** Approved by the user on 2026-12-23. Its remaining checks moved to the [S01B contract](s01b-contract.md) the same day
- **Authorities:** `milestone.md` S01A, `specs.md`, [ADR-005](../decisions/005-supabase-migration.md), and [ADR-006](../decisions/006-supabase-connection.md)

## Boundary

Replace Neon with Supabase under the existing S01 behavior. Routes, authentication, request IDs, error format, and the diagnostic pages do not change. The [S01 contract](s01-contract.md) still governs them.

No user tables, S02 conventions, product UI, or production deployment belong here. The deployed database diagnostic stays read-only.

## Starting state

| Item | State | Source |
| --- | --- | --- |
| Supabase project | Created; Free plan; `us-east-2` (Ohio) | User screenshot |
| Data API off, automatic RLS on | Reported by the user; checked in AT-05 | User |
| Database password | Held by the user, outside the repository and chat | User |
| Neon project | Kept as the fallback until S01A is Done | ADR-005 |
| Local Docker | Installed (29.6.2) | Checked 2026-12-23 |

## Environments

| Environment | Database | Notes |
| --- | --- | --- |
| Local and CI | Disposable Postgres 17 container | No Supabase project used; lets CI run the transaction test |
| Preview | The existing Ohio Supabase project | Test data only until launch |
| Production | The same Ohio Supabase project | User decision, 2026-12-23: there will be no second project |

The user changed this section after approving the contract. It replaces the earlier plan for a second production project and has these consequences:

- **Region:** production will be in Ohio (`us-east-2`). Supabase does not allow a region change, so moving means creating a new project. That is simple only while no real data exists.
- **Shared database:** a preview deployment that uses this project could change real data after launch. Before the first real user, the user must choose how preview is separated or retired. This is an open launch decision.
- **Test data:** integration tests must not run against this project once real user data exists. S02 must remove `s01_transaction_probe`.
- **Migrations:** schema changes are tested in the local container and CI before they reach this project.

## Connection contract

ADR-006 defines the runtime path. In addition:

| Use | Connection |
| --- | --- |
| Deployed Worker | `HYPERDRIVE` binding, caching disabled |
| Local Worker | `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, pointing to the local container |
| Integration test and migrations | `DATABASE_URL` in the shell or CI only |
| Migrations against Supabase | Direct string, or session pooler if the network has no IPv6 |

- Connections to Supabase must be encrypted. Do not turn off certificate verification to make a connection work; use Supabase's root certificate.
- The Worker connects as `postgres` in S01A. S02's contract must decide on a role with fewer privileges before user tables exist.
- Public routes and `auth.me` must not open a database connection.
- Environment validation fails closed when the `HYPERDRIVE` binding is missing, without printing its value.

## Schema contract

- Apply `0000_s01_transaction_probe.sql` unchanged.
- Add one migration that enables RLS on `s01_transaction_probe`, with no policies. Migrations must not depend on Supabase's automatic RLS setting, because the local container does not have it.
- S02 still owns the migration workflow and the removal of the probe table.

## Expected file changes

| File | Change |
| --- | --- |
| `apps/api/src/database/client.ts` | `pg` client, Drizzle `node-postgres`, connection cleanup |
| `apps/api/src/database/probe.ts` | `batch` becomes `transaction` |
| `apps/api/src/database/schema.ts`, `apps/api/drizzle/` | RLS on the probe table |
| `apps/api/src/environment.ts`, `apps/api/src/app.ts` | `HYPERDRIVE` binding replaces `DATABASE_URL` |
| `apps/api/test/` | Updated bindings and a provider-neutral integration test |
| `apps/api/wrangler.jsonc` | Hyperdrive binding |
| `apps/api/package.json`, `pnpm-lock.yaml` | Add pinned `pg` 8.16.3 or later and its types; remove Neon |
| `.github/workflows/ci.yml` | Postgres 17 service for the integration test |
| `apps/api/.dev.vars.example`, runbook, `specs.md` | New setup and limits |
| `.gitattributes` | Force LF line endings; Git on Windows otherwise checks files out as CRLF and `format:check` fails |

## Acceptance tests

| ID | Given / action | Required result |
| --- | --- | --- |
| AT-01 | Apply all migrations to a blank local container and to the Supabase project | Both succeed; the probe table exists with RLS enabled |
| AT-02 | Run the transaction probe locally, in CI, and once against Supabase | Write/read returns one row; the failed transaction leaves zero rows; cleanup leaves zero fixture rows |
| AT-03 | Run signed-in identity and database checks on the deployed preview | Both succeed through Hyperdrive |
| AT-04 | Repeat S01's health, missing-auth, invalid-auth, and unknown-route tests | Same responses as S01 |
| AT-05 | Request the probe table through Supabase's Data API with the publishable key | No read or write succeeds; the reason (API off, or denied) is recorded |
| AT-06 | Search application code, manifests, lockfile, and preview bindings for Neon | No Neon package is installed, imported, or bound. Historical documents and Drizzle's optional peer-dependency entries in the lockfile are excluded |
| AT-07 | Record five post-idle and five warm signed-in pairs on one deployed version | CPU, Worker wall, and browser time recorded for every sample |
| AT-08 | Send 25 signed-in database checks in sequence | All succeed; database connections return to a stable level instead of growing |
| AT-09 | Scan build output, logs, evidence, and commits | No password, connection string, token, or personal browser content |
| AT-10 | Omit the Hyperdrive binding; make the database unreachable | Bounded errors with a request ID and no internal detail |
| AT-11 | Run the full CI workflow | Passes, with the integration test executed and not skipped |

### Measurement rules

- **CPU:** every database-route sample must be 10 ms or less. S01 already recorded one 12 ms `auth.me` sample without a database call, so report `auth.me` separately. Escalate any sample above 10 ms.
- **Latency:** no fixed limit. If the warm database-route Worker-wall median is above 300 ms, test Cloudflare placement near `aws:us-east-2` and record both results.
- **Comparison:** state that Neon ran in Oregon and Supabase runs in Ohio. Do not present the difference as provider speed alone.
- "Post-idle" means more than five minutes without a database request. Supabase does not document a five-minute sleep, so do not call these cold starts.

## Order of work

1. **Implementation pass:** code, local container, and CI. No external service changes.
2. **Early preview check, separately authorized:** the user creates the Hyperdrive configuration in the Cloudflare dashboard, entering the connection string there. Then apply migrations, deploy to preview, and take a few CPU samples.
3. If CPU or connectivity fails, follow the ADR-006 fallback order. If the fallbacks fail, stop and return to the user.
4. **Verification pass:** remaining acceptance tests and evidence under `docs/evidence/s01a/`.
5. **Closeout pass:** ADR updates, roadmap status, and a pull request the user merges.

**Rollback:** the Neon-backed preview version and its `DATABASE_URL` secret stay in place until AT-01 to AT-05 pass. Removing the secret completes AT-06. Deleting the Neon project always needs separate user approval.

## Pausing and backups

- **Pausing:** a paused preview project is acceptable. The runbook must describe how to resume it from the dashboard. The app must return its normal bounded error while the database is unavailable.
- **Backups:** none are needed for the probe table. Before real user data exists, production must use either a paid plan with automatic backups or a scheduled dump whose restore has been tested. The user makes that choice before launch.

## User actions

1. Approve this contract and ADR-006.
2. Before step 2, create the Hyperdrive configuration with caching disabled and share only its ID.
3. Put the Supabase connection string in a local, Git-ignored file for the migration and AT-02 run. Never paste it into chat.
4. Sign in to the preview for AT-03, AT-07, and AT-08.

## Next permitted pass

After approval, the next permitted pass is the **S01A implementation pass** only. It does not authorize external service changes, deployment, or S02.
