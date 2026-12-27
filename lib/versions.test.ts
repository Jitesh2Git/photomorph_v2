import { describe, expect, it, vi } from "vitest";
import { currentVersionOf, filesOf, findVersion, isTransparent } from "@/lib/versions";
import { ImageModel } from "@/models/image";

vi.mock("server-only", () => ({}));

const folder = `local/users/${"a".repeat(24)}`;
const original = `${folder}/photo`;
const result = `${folder}/edit-1`;

// The original, a crop, an AI edit of the crop, and a turn of the AI result.
const image = (currentVersion: number) =>
  new ImageModel({
    ownerId: "a".repeat(24),
    publicId: original,
    format: "heic",
    width: 800,
    height: 600,
    bytes: 1000,
    title: "Photo",
    currentVersion,
    versions: [
      { n: 1, op: "original" },
      {
        n: 2,
        op: "crop",
        parent: 1,
        transformation: "c_crop,h_300,w_400",
        width: 400,
        height: 300,
      },
      {
        ...{ n: 3, op: "restore", parent: 2, publicId: result },
        ...{ width: 400, height: 300, format: "jpg", bytes: 500 },
      },
      {
        ...{ n: 4, op: "rotate", parent: 3, publicId: result, transformation: "a_90" },
        ...{ width: 300, height: 400 },
      },
    ],
  }).toObject();

describe("currentVersionOf", () => {
  it("finds the file, the edits on it and the size", () => {
    expect(currentVersionOf(image(1))).toEqual({
      ...{ publicId: original, transformation: null },
      ...{ width: 800, height: 600, format: "heic", bytes: 1000 },
    });
    expect(currentVersionOf(image(2))).toEqual({
      ...{ publicId: original, transformation: "c_crop,h_300,w_400" },
      ...{ width: 400, height: 300, format: "heic", bytes: null },
    });
    expect(currentVersionOf(image(3))).toEqual({
      ...{ publicId: result, transformation: null },
      ...{ width: 400, height: 300, format: "jpg", bytes: 500 },
    });
    expect(currentVersionOf(image(4))).toEqual({
      ...{ publicId: result, transformation: "a_90" },
      ...{ width: 300, height: 400, format: "jpg", bytes: null },
    });
  });
});

describe("findVersion", () => {
  it("finds any version, not only the current one", () => {
    expect(findVersion(image(4), 2)?.width).toBe(400);
    expect(findVersion(image(4), 5)).toBeNull();
  });
});

describe("filesOf", () => {
  it("lists every file once, whichever version is current", () => {
    expect(filesOf(image(1))).toEqual([original, result]);
    expect(filesOf({ publicId: original, versions: [] })).toEqual([original]);
  });
});

describe("isTransparent", () => {
  it("follows the versions back to where the background was removed", () => {
    const file = (n: number, op: string, parent: number, format: "jpg" | "webp") => ({
      ...{ n, op, parent, format, publicId: `${folder}/edit-${n}`, transformation: null },
    });
    const versions = [
      { n: 1, op: "original" },
      file(2, "background-remove", 1, "webp"),
      { n: 3, op: "rotate", parent: 2, publicId: `${folder}/edit-2`, transformation: "a_90" },
      file(4, "upscale", 3, "webp"),
      file(5, "background-replace", 4, "jpg"),
      { n: 6, op: "crop", parent: 1, transformation: "c_crop" },
      file(7, "upscale", 1, "webp"),
    ];
    const edited = { ...image(1), versions } as unknown as ReturnType<typeof image>;
    const see = versions.map(({ n }) => isTransparent(edited, n));
    expect(see).toEqual([false, true, true, true, false, false, false]);
    expect(isTransparent(edited, 99)).toBe(false);
  });
});
