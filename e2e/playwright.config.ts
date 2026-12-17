import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests (Fable review A10-01): the app in a real browser, against the dev server, with
 * the real-game fixtures loaded through dev/seed. Run with `npm run e2e`. On the owner's PC the
 * browser is the installed Edge; elsewhere set CHROMIUM_PATH (in the cloud sessions:
 * /opt/pw-browsers/chromium).
 */
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: '.',
  // The production-build and release tests have their own configs (playwright.prod.config.ts,
  // playwright.release.config.ts).
  testIgnore: ['prod/**', 'release/**'],
  timeout: 180_000,
  fullyParallel: false,
  // 6 workers: 16.4 min at 1, 5.5 min at 6 on the owner's PC (test-speed round, 2026-12-08); more
  // made real-engine tests time out. Still overridable with --workers.
  workers: 6,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5317',
    // A phone (iPhone 12-15) unless a test sets its own size.
    viewport: { width: 390, height: 844 },
    trace: 'off',
    // R4 Task 7: the background analysis is on by default. The suite runs with it off, so a test
    // is not slowed by an engine it did not ask for, unless CBM_BACKGROUND=on: then every page
    // starts as a reader's does (and seed() turns it on too). Tests of the default clear this.
    ...(process.env.CBM_BACKGROUND === 'on'
      ? {}
      : {
          storageState: {
            cookies: [],
            origins: [
              {
                origin: 'http://localhost:5317',
                localStorage: [{ name: 'cbm.background', value: 'off' }],
              },
            ],
          },
        }),
    ...(executablePath
      ? { launchOptions: { executablePath, args: ['--no-sandbox'] } }
      : { channel: 'msedge' }),
  },
  webServer: {
    command: 'npx vite --port 5317 --strictPort',
    cwd: '..',
    url: 'http://localhost:5317',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
