import { describe, expect, it } from "vitest";
import { albumSchema, parseTags, tagsSchema } from "@/lib/validation/organise";

const id = "a".repeat(24);
const accepts = (tags: string) => tagsSchema.safeParse({ id, tags }).success;

describe("tags", () => {
  it("are lowercase, trimmed and used once", () => {
    expect(parseTags(" Beach, sun ,beach,, ")).toEqual(["beach", "sun"]);
    expect(parseTags("")).toEqual([]);
  });

  it("are at most 20, of 30 characters each", () => {
    const many = (count: number) => Array.from({ length: count }, (_, i) => `t${i}`).join(",");
    expect(accepts(many(20))).toBe(true);
    expect(accepts(many(21))).toBe(false);
    expect(accepts("x".repeat(30))).toBe(true);
    expect(accepts("x".repeat(31))).toBe(false);
  });
});

describe("albumSchema", () => {
  it("needs a name of 1 to 50 characters", () => {
    expect(albumSchema.parse({ name: " Trips " })).toEqual({ name: "Trips" });
    expect(albumSchema.safeParse({ name: " " }).success).toBe(false);
    expect(albumSchema.safeParse({ name: "x".repeat(51) }).success).toBe(false);
  });
});
