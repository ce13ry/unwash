import { defineConfig } from '@playwright/test';
import accountFixture from './playwright.p1.config.mjs';

export default defineConfig({
  ...accountFixture,
  testMatch: ['teaching.e2e.mjs', 'lock-in.e2e.mjs'],
  webServer: {
    command:
      'corepack pnpm --filter @unwash/api exec tsx test/start-teaching-browser.ts',
    url: 'http://127.0.0.1:8787/api/health',
  },
});
