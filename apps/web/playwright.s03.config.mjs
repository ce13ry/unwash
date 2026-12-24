import process from 'node:process';
import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:5179';

export default defineConfig({
  testDir: './browser',
  testMatch: 's03.e2e.mjs',
  globalSetup: './browser/start-s03-fixture.mjs',
  use: {
    baseURL: origin,
    browserName: 'chromium',
    channel: process.env.S03_BROWSER_CHANNEL,
  },
});
