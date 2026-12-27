import process from 'node:process';
import { defineConfig } from '@playwright/test';

// Checks the output of `pnpm build`. Installation needs a full browser, so this
// uses the installed Chrome by default.
export default defineConfig({
  testDir: './browser',
  testMatch: 'built-app.e2e.mjs',
  use: { channel: process.env.INSTALL_BROWSER_CHANNEL ?? 'chrome' },
});
