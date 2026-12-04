import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the production build served by `astro preview`.
// Locally they use the installed Chrome; CI installs Playwright's Chromium.
const port = 4322;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.CI ? undefined : 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.CI ? undefined : 'chrome' } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npx astro preview --port ${port} --host 127.0.0.1 --ignore-lock`, port, reuseExistingServer: !process.env.CI },
});
