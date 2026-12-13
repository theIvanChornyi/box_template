import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:48632',
    viewport: { width: 1366, height: 900 },
    channel: process.env['PLAYWRIGHT_CHANNEL'] || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm dev --port 48632',
    url: 'http://127.0.0.1:48632',
    reuseExistingServer: false,
  },
});
