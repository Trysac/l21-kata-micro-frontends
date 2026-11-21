import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against dist/ served on 127.0.0.1:22102 (one worker, protocol §3.0.3). The same flows run on
 * the micro-frontends shell (`mfe`, at /) and on the control SPA (`control`, at /control/).
 * E2E_ENGINES adds the @flow specs on other engines: `all`, or a comma list (webkit, firefox).
 */
const wanted = (process.env.E2E_ENGINES ?? '').split(',').map((s) => s.trim());
const on = (name: string) => wanted.includes('all') || wanted.includes(name);
const BASE = 'http://127.0.0.1:22102';
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005 } },
  // One baseline per page for both apps (e2e/visual.spec.ts): same pixels or a failure.
  snapshotPathTemplate: 'e2e/__screenshots__/{arg}{ext}',
  reporter: [['list'], ['json', { outputFile: '.cache/playwright.json' }]],
  use: { locale: 'en-GB', timezoneId: 'America/Lima', serviceWorkers: 'allow' },
  webServer: {
    command: 'node scripts/serve.ts dist 22102',
    url: `${BASE}/`,
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    { name: 'mfe', use: { ...devices['Desktop Chrome'], baseURL: `${BASE}/` } },
    {
      name: 'control',
      use: { ...devices['Desktop Chrome'], baseURL: `${BASE}/control/` },
      grep: /@flow|@control|@visual/,
    },
    { name: 'mfe-mobile', use: { ...devices['Pixel 7'], baseURL: `${BASE}/` }, grep: /@mobile/ },
    ...(on('webkit')
      ? [
          {
            name: 'mfe-webkit',
            use: { ...devices['Desktop Safari'], baseURL: `${BASE}/` },
            grep: /@flow/,
          },
        ]
      : []),
    ...(on('firefox')
      ? [
          {
            name: 'mfe-firefox',
            use: { ...devices['Desktop Firefox'], baseURL: `${BASE}/` },
            grep: /@flow/,
          },
        ]
      : []),
  ],
});
