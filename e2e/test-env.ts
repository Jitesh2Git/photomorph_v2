// Where the e2e tests run: their own production server on port 3100 (so it can
// run next to `pnpm dev` on 3000) and their own database, never `photomorph`.
export const E2E_PORT = 3100;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
export const E2E_MONGODB_URI =
  process.env.E2E_MONGODB_URI ?? "mongodb://127.0.0.1:27017/photomorph_test?directConnection=true";

// The stand-in for Cloudinary (e2e/cloudinary-stub.ts), and the fake account it accepts.
export const STUB_PORT = 3101;
export const STUB_KEYS = { cloudName: "e2e", apiKey: "0", apiSecret: "e2e-fake-secret" };
