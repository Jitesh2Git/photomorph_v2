import { afterEach, describe, expect, it, vi } from "vitest";
import { makeZip, zipNames } from "@/lib/zip";

const names = (...titles: string[]) => zipNames(titles.map((title) => ({ title, format: "jpg" })));

describe("zipNames", () => {
  it("never repeats a name, ignoring case", () => {
    expect(names("Sea", "sea", "Sea", "Sea (2)")).toEqual([
      "Sea.jpg",
      "sea (2).jpg",
      "Sea (3).jpg",
      "Sea (2) (2).jpg",
    ]);
  });

  it("can't leave the folder it's unpacked in", () => {
    expect(names("../../etc/passwd", "a\\b:c", "...", " x. ")).toEqual([
      "-..-etc-passwd.jpg",
      "a-b-c.jpg",
      "image.jpg",
      "x.jpg",
    ]);
  });
});

describe("makeZip", () => {
  const file = { title: "a", format: "jpg", url: "https://x.test/a", createdAt: "2026-01-02" };
  afterEach(() => vi.unstubAllGlobals());

  it("puts every file in, and reports progress", async () => {
    vi.stubGlobal("fetch", async () => new Response("pixels"));
    const counts: number[] = [];
    const zip = await makeZip([file, file], (count) => counts.push(count));
    const text = await zip.text();
    expect(text.startsWith("PK")).toBe(true);
    expect(text).toContain("a (2).jpg");
    expect(counts).toEqual([1, 2]);
  });

  it("fails rather than leave a file out", async () => {
    vi.stubGlobal("fetch", async () => new Response("no", { status: 404 }));
    await expect(makeZip([file], () => {})).rejects.toThrow("404");
  });
});
