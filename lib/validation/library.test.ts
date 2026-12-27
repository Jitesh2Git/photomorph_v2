import { describe, expect, it } from "vitest";
import { libraryHref, libraryQuerySchema, renameImageSchema } from "@/lib/validation/library";

const album = "a".repeat(24);
const after = `1700000000000-${album}`;

describe("libraryQuerySchema", () => {
  it("reads every filter", () => {
    const query = { album, tag: "beach", fav: "1", sort: "oldest", after };
    expect(libraryQuerySchema.parse({ ...query, tag: " Beach " })).toEqual(query);
  });

  it("ignores values that make no sense, and anything it doesn't know", () => {
    expect(
      libraryQuerySchema.parse({
        album: "x",
        tag: ["a", "b"],
        fav: "yes",
        sort: "size",
        after: `{"$gt":""}`,
        ownerId: album,
      }),
    ).toEqual({ sort: "newest" });
  });
});

describe("libraryHref", () => {
  it("leaves out the defaults and survives a round trip", () => {
    expect(libraryHref({ sort: "newest" })).toBe("/library");
    const query = libraryQuerySchema.parse({
      album,
      tag: "a & b",
      fav: "1",
      sort: "oldest",
      after,
    });
    const params = new URL(libraryHref(query), "http://x").searchParams;
    expect(libraryQuerySchema.parse(Object.fromEntries(params))).toEqual(query);
  });
});

describe("renameImageSchema", () => {
  it("needs a title", () => {
    expect(renameImageSchema.safeParse({ id: album, title: "  " }).success).toBe(false);
    expect(renameImageSchema.parse({ id: album, title: " Sea " }).title).toBe("Sea");
  });
});
