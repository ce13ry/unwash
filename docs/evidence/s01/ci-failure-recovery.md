# S01 CI Failure/Recovery Evidence

- Status: Passed (AT-08)
- Date: 2026-12-23
- Workflow: `CI` (`.github/workflows/ci.yml`), job `check`, step `pnpm check`
- Branch: `evidence/s01-at08-ci` (evidence only; never merge)
- Trigger: draft PR <https://github.com/ce13ry/unwash/pull/1>, closed unmerged

## Runs

Each fault was added in its own file and commit, then removed before the next.

| Step | Commit | CI run | Result | Observed cause |
| --- | --- | --- | --- | --- |
| Clean baseline | `003bd62` | [51446508532](https://github.com/ce13ry/unwash/actions/runs/51446508532) | Success | 19 tests passed, 1 skipped; builds completed |
| TypeScript fault | `d4bca94` | [51446553633](https://github.com/ce13ry/unwash/actions/runs/51446553633) | Failure | `apps/api/src/at08-type-fault.ts(2,14): error TS2322` |
| Restore | `245b893` | [51446595917](https://github.com/ce13ry/unwash/actions/runs/51446595917) | Success | 19 tests passed, 1 skipped; builds completed |
| Unit-assertion fault | `043bad6` | [51446639736](https://github.com/ce13ry/unwash/actions/runs/51446639736) | Failure | `at08-test-fault.test.ts`: `expected 2 to be 3`; the other 12 API tests passed |
| Restore | `b6ca67c` | [51446685006](https://github.com/ce13ry/unwash/actions/runs/51446685006) | Success | 19 tests passed, 1 skipped; builds completed |

In both failing runs, install and all setup steps succeeded and only
`pnpm check` failed. Format and lint passed in both, and typecheck passed in
the unit-assertion run. The remaining web task was then stopped by pnpm
(`SIGTERM`); it was not a second fault.

The skipped test is the live Neon probe. CI has no `DATABASE_URL`, so these
runs do not test the database transaction.

## Isolation

- The baseline and both restored commits have the same Git tree,
  `14599458eda7e14c9aa878caa1d173e26e9a52c1`.
- `main` stayed at `cc7b899`, locally and on GitHub. Neither fault file was
  created in the main working tree.
- The branch was built in a separate clone from the uncommitted S01 files.
  Those files matched the working tree, ignoring line endings. S01 evidence,
  runbook, contract, and new decision documents were left out because CI does
  not use them.
- Before the push, a scan of the snapshot found none of the configured Clerk
  keys or the Neon URL, password, or hostname. The repository is public.

This proves the workflow on the S01 snapshot. S01 itself is not yet committed
to `main`.
