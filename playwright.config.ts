import { defineConfig, devices } from '@playwright/test';

if (!process.env.TEST_DB_HOST) throw new Error('Configura TEST_DB_HOST y las credenciales de SQL Server de pruebas.');

const port = process.env.PLAYWRIGHT_PORT ?? '4173';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/server.ts',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: 'retain-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});
