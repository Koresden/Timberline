import { defineConfig, devices } from '@playwright/test';

// Smoke-only in Phase 0. Phase 4 (qa) expands this to the full
// measure -> plan -> simulate flow across the six fixtures.
export default defineConfig({
  testDir: './e2e',
  // The offline/SW specs need the production build (the service worker is
  // disabled in `vite dev`), so they run from their own configs — see
  // playwright.offline.config.ts and playwright.swupdate.config.ts. Keep them
  // out of the dev suite.
  testIgnore: ['**/offline.spec.ts', '**/sw-update.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5180',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 7'],
        // DB-11 camera-sight specs: a fake camera device + auto-granted
        // permission prompt, so the live-viewfinder path runs headlessly.
        // Harmless for specs that never touch the camera.
        launchOptions: {
          args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
        },
      },
    },
  ],
  // Boot the real app for e2e; reuse a running dev server locally.
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5180',
    reuseExistingServer: !process.env.CI,
  },
});
