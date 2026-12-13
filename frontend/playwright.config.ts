import { defineConfig, devices } from "@playwright/test";

const useExternalServers = process.env.PW_EXTERNAL_SERVERS === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-1280x680",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 680 },
      },
    },
    {
      name: "mobile-375x667",
      use: {
        ...devices["Pixel 5"],
        viewport: { width: 375, height: 667 },
      },
    },
  ],
  webServer: [
    {
      command: "node e2e/mock-laravel-server.mjs",
      url: "http://127.0.0.1:4010/api/v1/health",
      reuseExistingServer: useExternalServers,
      timeout: 30_000,
    },
    {
      command: "node node_modules/next/dist/bin/next start -p 3100 -H 127.0.0.1",
      url: "http://127.0.0.1:3100",
      reuseExistingServer: useExternalServers,
      timeout: 60_000,
      env: {
        LARAVEL_API_URL: "http://127.0.0.1:4010",
      },
    },
  ],
});
