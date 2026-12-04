import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run against a LOCAL Supabase (`npx supabase start`), never
// the hosted project. The dev server is started in Vite's "e2e" mode, which
// loads .env.e2e.local after .env and so overrides the Supabase URL and key
// (see tests/e2e/global-setup.js, which refuses to run if that isn't local).
const PORT = 5174

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.js',
  // The demo path shares a seller and buyer, and some steps wait on the app's
  // 4 s message polling, so keep it simple: one worker, generous timeouts.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run dev -- --mode e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    // Never attach to a dev server we didn't start: it could be pointed at the hosted project.
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
