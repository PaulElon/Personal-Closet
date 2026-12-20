import { defineConfig, devices } from '@playwright/test';

// E2E runs against the production build (vite preview) so the service worker and
// chunking behave exactly like the deployed app.
// PW_PORT lets agents or terminals run suites side by side without sharing (or killing) one server (review L15).
const PORT = Number(process.env.PW_PORT ?? 4173);

// CI installs WebKit (Safari's engine) and runs the iPhone/iPad projects on it. Sandboxes without a
// WebKit download can set PW_CHROME=1 to run every project on the locally installed Chrome instead
// (same viewports, touch and device scale; different engine).
const useChrome = !!process.env.PW_CHROME;
const engine = useChrome ? { browserName: 'chromium' as const, channel: 'chrome' } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15 Pro'], ...engine } },
    { name: 'ipad', use: { ...devices['iPad Pro 11 landscape'], ...engine } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 }, ...(useChrome ? { channel: 'chrome' } : {}) } }
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
