import process from 'node:process';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  testMatch: [
    'p1.e2e.mjs',
    'placement.e2e.mjs',
    'learning-plan.e2e.mjs',
    'learning-home.e2e.mjs',
    'installable.e2e.mjs',
  ],
  globalSetup: './browser/start-p1-fixture.mjs',
  use: {
    baseURL: 'http://127.0.0.1:5182',
    browserName: 'chromium',
    channel: process.env.P1_BROWSER_CHANNEL,
  },
});
