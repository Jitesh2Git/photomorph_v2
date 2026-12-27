import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES } from "@/lib/image-limits";
import { importUrlSchema, uploadRequestSchema } from "@/lib/validation/upload";

const accepts = (changes: object) =>
  uploadRequestSchema.safeParse({ fileName: "a.jpg", size: 100, type: "image/jpeg", ...changes })
    .success;

describe("uploadRequestSchema", () => {
  it("accepts the allowed types up to 10 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/heic"]) {
      expect(accepts({ type })).toBe(true);
    }
    expect(accepts({ size: MAX_IMAGE_BYTES })).toBe(true);
  });

  it("refuses other types, empty files and files over 10 MB", () => {
    expect(accepts({ type: "image/gif" })).toBe(false);
    expect(accepts({ type: "image/svg+xml" })).toBe(false);
    expect(accepts({ size: 0 })).toBe(false);
    expect(accepts({ size: MAX_IMAGE_BYTES + 1 })).toBe(false);
  });

  it("goes by the name only when the browser sends no type", () => {
    expect(accepts({ fileName: "IMG_1.HEIC", type: "" })).toBe(true);
    expect(accepts({ fileName: "a.jpg", type: "" })).toBe(false);
    expect(accepts({ fileName: "a.heic", type: "text/html" })).toBe(false);
  });
});

describe("importUrlSchema", () => {
  const accepts = (url: string) => importUrlSchema.safeParse({ url }).success;

  it("accepts web addresses only", () => {
    expect(accepts(" https://example.com/a.jpg?w=1 ")).toBe(true);
    expect(accepts("http://example.com/a")).toBe(true);
    for (const bad of [
      "",
      "example.com/a.jpg",
      "/etc/passwd",
      ".env.local",
      "file:///etc/passwd",
      "ftp://example.com/a.jpg",
      "s3://bucket/a.jpg",
      "data:image/png;base64,AAAA",
      "https://user:pass@example.com/a.jpg",
    ]) {
      expect(accepts(bad), bad).toBe(false);
    }
  });
});
