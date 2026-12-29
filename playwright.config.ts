import { defineConfig, devices } from '@playwright/test';

if (!process.env.TEST_DB_HOST) throw new Error('Configura TEST_DB_HOST y las credenciales de MariaDB de pruebas.');

const port = process.env.PLAYWRIGHT_PORT ?? '4173';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/server.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], channel: process.env.PLAYWRIGHT_CHANNEL } },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13'] } }
  ]
});
