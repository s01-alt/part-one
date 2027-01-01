import { defineConfig, devices } from "@playwright/test";
import { E2E_URL } from "./e2e/env.mjs";

/**
 * End-to-end tests against a production build on a separate test database.
 *   npm run test:e2e
 * Needs the local Postgres (see docs/local-development.md).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: E2E_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node e2e/server.mjs",
    url: `${E2E_URL}/shop`,
    timeout: 600_000,
    reuseExistingServer: false,
    stdout: "pipe",
  },
});
