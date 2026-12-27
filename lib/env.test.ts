import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// lib/env.ts checks process.env when it's imported, so each test imports it afresh.
const load = async (root: string, vercelEnv?: string) => {
  vi.stubEnv("CLOUDINARY_ROOT", root);
  vi.stubEnv("VERCEL_ENV", vercelEnv);
  return (await import("@/lib/env")).env;
};

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("MONGODB_URI", "mongodb://127.0.0.1:27017/photomorph_test");
  vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", "test-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CLOUDINARY_ROOT", () => {
  it("accepts local off Vercel and prod on Vercel production", async () => {
    expect((await load("local")).CLOUDINARY_ROOT).toBe("local");
    vi.resetModules();
    expect((await load("prod", "production")).CLOUDINARY_ROOT).toBe("prod");
  });

  it("refuses the other environment's root", async () => {
    await expect(load("prod")).rejects.toThrow("CLOUDINARY_ROOT");
    vi.resetModules();
    await expect(load("local", "production")).rejects.toThrow("CLOUDINARY_ROOT");
  });
});

describe("CLOUDINARY_URL", () => {
  it("is refused with real keys, and on Vercel", async () => {
    vi.stubEnv("CLOUDINARY_URL", "cloudinary://0:x@e2e?upload_prefix=http://127.0.0.1:3101");
    await expect(load("local")).rejects.toThrow("CLOUDINARY_URL");
    vi.resetModules();
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "e2e");
    await expect(load("prod", "production")).rejects.toThrow("CLOUDINARY_URL");
    vi.resetModules();
    expect((await load("local")).CLOUDINARY_CLOUD_NAME).toBe("e2e");
  });
});
