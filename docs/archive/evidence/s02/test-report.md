# S02 Data Foundation Test Report

- **Contract:** [S02](../../contracts/s02-contract.md)
- **Reviewed release:** `9a88a932` on `main`, including [implementation PR #7](https://github.com/ce13ry/unwash/pull/7) and [CI fix PR #8](https://github.com/ce13ry/unwash/pull/8)
- **Automated evidence:** [CI on merged main](https://github.com/ce13ry/unwash/actions/runs/51513965027), with 34 API tests and 7 web tests passed alongside formatting, lint, type checks, and the build smoke check
- **Live target:** The existing Unwash Supabase project and [Unwash on Vercel](https://unwash.vercel.app)

## Acceptance evidence

| Check | Result | Evidence |
| --- | --- | --- |
| AT-01 Blank database and schema parity | Pass | The database suite applies 0000–0005 on PostgreSQL 17, runs a concurrent migration runner, and compares the resulting columns, constraints, indexes, RLS, and owner with Drizzle and the documented SQL-only trigger. The probe and curriculum seed rows are absent. |
| AT-02 Identity, state, and profile constraints | Pass | PostgreSQL rejects duplicate Clerk IDs for active and soft-deleted accounts, invalid onboarding and pronunciation states, invalid pace, and incomplete placement or lock states. Valid partial and complete profiles pass. |
| AT-03 Independent tracks and releases | Pass | Simplified and Traditional fixtures use distinct track IDs and overlapping level ordinals. Cross-track level references fail. A pronunciation edit preserves the track. Published release updates and deletes fail, and referenced levels and tracks cannot be deleted. |
| AT-04 Isolated database tests | Pass | Tests create separate databases for deterministic fixtures and use separate connections for concurrent operation cases. The harness rejects a remote URL and connection-option overrides. GitHub CI verifies the current workflow marker on its disposable PostgreSQL service. |
| AT-05 Retry and transaction rollback | Pass | A retry after a simulated lost response returns the stored result and applies one write. An exception after the write rolls back both the change and the receipt. A receipt without a result cannot commit. |
| AT-06 Simultaneous retries and conflicts | Pass | A second connection waits for the first. Matching requests return the same result, a different payload or operation name is rejected, and a different user can independently use the same operation ID. |
| AT-07 Expiry and cleanup | Pass | Cleanup keeps live receipts, and a pruned ID remains expired on replay. Future-skew validation and a retry waiting past expiration are covered. The runbook’s bounded purge removed 1,000 and then one expired row in two synthetic batches. |
| AT-08 Legacy baseline and migration history | Pass | The suite checks drift rejection, baseline from 0000–0002, checksum mismatch, rollback of an injected failure, and resumption. A repeat on the disposable database applies zero migrations. Supabase’s private ledger records 0000–0002 as baselined and 0003–0005 as applied. |
| AT-09 Restricted database access | Pass | CI tests canary tables, routines, and sequences under realistic grants and defaults. The live catalog confirmed ownership and RLS for all seven private tables, denial for Supabase public roles, curriculum-only runtime reads, and denial of writes, schema creation, owner assumption, and RLS bypass for the runtime. The new login also connected successfully through the transaction pooler. |
| AT-10 Read-only diagnostic and probe retirement | Pass | The probe table, module, test, and fixture were retired. The new Vercel Production build serves the public health route, rejects anonymous diagnostic calls with 401, and a successful diagnostic query was observed in Supabase under `unwash_api`. The unavailable-database response is covered by automated tests. |
| AT-11 Backup and restore | Pass | A Windows current-user encrypted archive of the empty legacy probe was saved before migration and verified by decrypting and reading the full archive. A 25,906-byte synthetic archive restored in 244 ms on disposable PostgreSQL. The restore preserved one row in each product table, six ledger records, RLS, runtime grants, and validated constraints. The read-only API database diagnostic passed against the restore. |
| AT-12 Build, rollout, and capacity | Pass | The merged release passed CI and the public health check. A synthetic sample of 1,001 receipts occupied 811,008 bytes including indexes, about 810 bytes per receipt. At 46,000 live receipts that is about 37 MB at the sampled size, before growth from dead rows, cleanup lag, or other data. The registered API request budget remains 23 per active learner per day. |

## Live rollout and recovery

The implementation merge deployed during the CI repair. Both the serving build and rollback candidate used the table-independent diagnostic, and the public health check passed. The separate Supabase and Vercel authorizations followed green CI. The verified rollout baselined the legacy files, applied the new SQL, and then deployed the same reviewed commit with the new Production credential. Keep applying compatible SQL before merging future code that depends on it.

The PC archive covers the empty legacy table present immediately before S02. A temporary plaintext export created during the backup attempt was removed. Before inviting friends, verify a fresh encrypted archive of the current application schema and confirm the backup cadence with the owner. The encrypted backup and restricted connection value stay on the owner’s PC outside Git. See the [database runbook](../../../runbooks/s02-database.md).
