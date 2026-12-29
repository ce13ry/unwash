# S03 teaching-card fixture

Follow the PowerShell dev-server steps in the [S03 contract](../../../../../docs/archive/contracts/s03-contract.md#teaching-card-fixture). The fixture picker appears after the teaching card, and the Home link jumps to it.

To run the local Chromium checks from the repository root, install Playwright Chromium once and run the fixture test command.

```powershell
corepack pnpm --filter @unwash/web exec playwright install chromium
corepack pnpm --filter @unwash/web test:s03-browser
```

With Google Chrome already installed, set `$env:S03_BROWSER_CHANNEL = 'chrome'` in the test session instead of downloading a browser. The test starts and stops its own local Vite server and puts screenshots under `apps/web/test-results/`. The browser checks include simulated larger text and blocked fonts. The [acceptance checklist](../../../../../docs/archive/contracts/s03-contract.md#acceptance-checks-for-implementation-and-verification) also calls for manual text-only zoom and cross-platform fallback review.

Run `corepack pnpm tokens:generate` after editing the shared TypeScript token source. `corepack pnpm tokens:check` verifies the generated CSS is current.
