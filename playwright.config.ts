import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, E2E_MONGODB_URI, E2E_PORT, STUB_KEYS, STUB_PORT } from "./e2e/test-env";

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // One worker: the tests share one database and one server.
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // A production build, like the real site. Next keeps `next dev`'s files in
  // .next/dev, so this build doesn't disturb a running `pnpm dev`.
  webServer: {
    command: `pnpm build && pnpm start -p ${E2E_PORT}`,
    url: `${E2E_BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      MONGODB_URI: E2E_MONGODB_URI,
      BETTER_AUTH_URL: E2E_BASE_URL,
      // Fake keys, so a test can never reach the real account or spend its credits.
      CLOUDINARY_CLOUD_NAME: STUB_KEYS.cloudName,
      CLOUDINARY_API_KEY: STUB_KEYS.apiKey,
      CLOUDINARY_API_SECRET: STUB_KEYS.apiSecret,
      // Cloudinary's library sends its calls here instead (lib/env.ts allows it only with
      // these fake keys). Only e2e/cloudinary.spec.ts runs something at this address.
      CLOUDINARY_URL: `cloudinary://${STUB_KEYS.apiKey}:${STUB_KEYS.apiSecret}@${STUB_KEYS.cloudName}?upload_prefix=http://127.0.0.1:${STUB_PORT}`,
      CLOUDINARY_ROOT: "local",
    },
  },
});
