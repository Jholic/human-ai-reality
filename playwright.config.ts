import { defineConfig, devices } from '@playwright/test';

// E2E runs against the production build served by `astro preview` under the real base path.
const useSystemChrome = !process.env['CI'] && process.env['PW_CHANNEL'] !== 'bundled';
// Set E2E_BASE_URL to run the same suite against a deployed site (no local server).
const remote = process.env['E2E_BASE_URL'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: remote ?? 'http://localhost:4322/human-ai-reality/',
    trace: 'off',
    ...(useSystemChrome ? { channel: 'chrome' } : {}),
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...(useSystemChrome ? { channel: 'chrome' } : {}) },
      grepInvert: /@mobile|@screenshots/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...(useSystemChrome ? { channel: 'chrome' } : {}) }, grep: /@mobile/ },
    { name: 'screenshots', use: { ...devices['Desktop Chrome'], ...(useSystemChrome ? { channel: 'chrome' } : {}) }, grep: /@screenshots/ },
  ],
  webServer: remote
    ? undefined
    : {
        command: 'npx astro preview --port 4322 --ignore-lock',
        url: 'http://localhost:4322/human-ai-reality/',
        reuseExistingServer: !process.env['CI'],
        timeout: 60_000,
      },
});
