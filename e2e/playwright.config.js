import { defineConfig, devices } from '@playwright/test';

// E2E tests run only locally, against the app started by hand (backend + frontend + Docker).
// They change the development database, so they run one at a time.
export default defineConfig({
  testDir: '.',
  globalSetup: './global-setup.js',
  workers: 1,
  retries: 0,
  // one test may wait up to 20 s for an e-mail, so the default 30 s is too short
  timeout: 60000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
