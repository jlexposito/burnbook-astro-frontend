// Browser smoke tests (tests/e2e/), run against the production build: `pnpm build`
// first, then `pnpm test:e2e`. CI runs them before deploying.
import { defineConfig, devices } from "@playwright/test";

const PORT = 4329;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // The service worker would answer from its cache: only its own test
    // turns it on
    serviceWorkers: "block",
    // CI: the Google Chrome already on GitHub's Ubuntu runners, so nothing is
    // downloaded or installed. Locally: Playwright's own Chromium (its image)
    ...(process.env.CI ? { channel: "chrome" } : {}),
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm preview --host 127.0.0.1 --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: !process.env.CI,
  },
});
