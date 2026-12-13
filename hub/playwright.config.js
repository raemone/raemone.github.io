// End-to-end screenshots of the hub at the iPad's size (1024×768), in WebKit,
// the engine behind Safari 15. Sample data only (?mock), at a fixed date and
// time zone, so the screenshots are stable.
//
//   npx playwright install webkit   (once)
//   npx playwright test
//
// HUB_E2E_BROWSER=chromium runs the same tests in Chromium, for machines that
// can't download WebKit. WebKit is what counts; CI uses it.
import { defineConfig } from '@playwright/test';

const browser = process.env.HUB_E2E_BROWSER || 'webkit';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:8765',
    viewport: { width: 1024, height: 768 },
    deviceScaleFactor: 1,
    hasTouch: true,
    timezoneId: 'America/New_York',
    locale: 'en-US',
    trace: 'off',
  },
  projects: [
    { name: browser, use: { browserName: browser === 'chromium' ? 'chromium' : 'webkit' } },
  ],
  webServer: {
    command: 'node e2e/serve.mjs',
    url: 'http://localhost:8765/hub/',
    reuseExistingServer: !process.env.CI,
  },
});
