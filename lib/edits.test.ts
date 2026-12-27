import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyBasicEdit } from "@/lib/edits";

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  updateOne: vi.fn(),
  makePreview: vi.fn(),
  getHardStop: vi.fn(),
  takeFromLimit: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getClient: async () => ({}) }));
vi.mock("@/lib/cloudinary", () => ({ makePreview: mocks.makePreview }));
vi.mock("@/lib/hard-stops", () => ({ getHardStop: mocks.getHardStop }));
vi.mock("@/lib/rate-limits", () => ({ takeFromLimit: mocks.takeFromLimit }));
vi.mock("@/models/image", () => ({
  ImageModel: {
    findOne: (filter: object) => ({ lean: async () => mocks.findOne(filter) }),
    updateOne: mocks.updateOne,
  },
}));

const userId = "a".repeat(24);
const imageId = "b".repeat(24);
const turn = { op: "rotate" as const, params: { angle: 90 as const } };
const original = { n: 1, op: "original", transformation: null };
const result = { n: 2, publicId: "result", width: 40, height: 30, format: "jpg", bytes: 5 };
const cropped = { n: 3, publicId: "result", width: 20, height: 10, transformation: "c_crop" };
const image = (versions: object[] = [original, result, cropped]) => ({
  ...{ publicId: "photo", format: "jpg", width: 80, height: 60, bytes: 9, currentVersion: 1 },
  versions,
});
const saved = () => mocks.updateOne.mock.calls.at(-1)?.[1].$push.versions;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.findOne.mockResolvedValue(image());
  mocks.updateOne.mockResolvedValue({ modifiedCount: 1 });
  mocks.makePreview.mockResolvedValue(true);
  mocks.getHardStop.mockResolvedValue(null);
  mocks.takeFromLimit.mockResolvedValue(true);
});

describe("applyBasicEdit", () => {
  it("adds the edit after the version's own edits, on its file", async () => {
    expect(await applyBasicEdit(userId, imageId, 3, turn)).toEqual({ ok: true, version: 4 });
    expect(mocks.makePreview).toHaveBeenCalledWith("result", "c_crop/a_90");
    expect(saved()).toEqual({
      ...{ n: 4, op: "rotate", params: { angle: 90 }, transformation: "c_crop/a_90" },
      ...{ parent: 3, publicId: "result", width: 10, height: 20 },
    });
  });

  it("keeps the new edit when the version already has edits", async () => {
    const flip = { op: "flip" as const, params: { direction: "horizontal" as const } };
    await applyBasicEdit(userId, imageId, 3, flip);
    expect(saved()).toMatchObject({ transformation: "c_crop/a_hflip", width: 20, height: 10 });
    const grey = {
      ...{ brightness: 0, contrast: 0, saturation: 0 },
      greyscale: true,
      sepia: false,
    };
    await applyBasicEdit(userId, imageId, 3, { op: "filters", params: grey });
    expect(saved()).toMatchObject({ transformation: "c_crop/e_grayscale", width: 20, height: 10 });
  });

  it("can start from an older version", async () => {
    expect(await applyBasicEdit(userId, imageId, 1, turn)).toEqual({ ok: true, version: 4 });
    expect(mocks.makePreview).toHaveBeenCalledWith("photo", "a_90");
    expect(saved()).toMatchObject({ n: 4, parent: 1, width: 60, height: 80 });
    expect(saved()).not.toHaveProperty("publicId");
  });

  it("always looks for the image among the user's own", async () => {
    await applyBasicEdit(userId, imageId, 1, turn);
    for (const [filter] of [...mocks.findOne.mock.calls, ...mocks.updateOne.mock.calls]) {
      expect(String(filter.ownerId)).toBe(userId);
    }
    mocks.findOne.mockResolvedValue(null);
    expect(await applyBasicEdit(userId, imageId, 1, turn)).toMatchObject({ ok: false });
  });

  it("saves nothing when Cloudinary can't make the edit", async () => {
    mocks.makePreview.mockResolvedValue(false);
    expect(await applyBasicEdit(userId, imageId, 1, turn)).toMatchObject({ ok: false });
    expect(mocks.updateOne).not.toHaveBeenCalled();
  });

  it("asks Cloudinary for nothing past a hard stop, a limit or 50 versions", async () => {
    const refused = async () => (await applyBasicEdit(userId, imageId, 1, turn)).ok === false;
    mocks.getHardStop.mockResolvedValueOnce("cloudinary");
    expect(await refused()).toBe(true);
    for (const blocked of ["edit-day", "edit-day-everyone"]) {
      mocks.takeFromLimit.mockImplementation(async (_who, action) => action !== blocked);
      expect(await refused()).toBe(true);
    }
    mocks.takeFromLimit.mockResolvedValue(true);
    mocks.findOne.mockResolvedValue(image(Array.from({ length: 50 }, () => original)));
    expect(await refused()).toBe(true);
    expect(mocks.makePreview).not.toHaveBeenCalled();
  });

  it("doesn't count an edit that makes no sense", async () => {
    const tooBig = { op: "crop" as const, params: { x: 0, y: 0, width: 81, height: 1 } };
    expect(await applyBasicEdit(userId, imageId, 1, tooBig)).toMatchObject({ ok: false });
    expect(await applyBasicEdit(userId, imageId, 9, turn)).toMatchObject({ ok: false });
    expect(mocks.takeFromLimit).not.toHaveBeenCalled();
  });

  it("takes the next number when another edit was saved first", async () => {
    mocks.updateOne.mockResolvedValueOnce({ modifiedCount: 0 });
    mocks.findOne
      .mockResolvedValueOnce(image())
      .mockResolvedValueOnce(image())
      .mockResolvedValue(image([original, result, cropped, { ...original, n: 4 }]));
    expect(await applyBasicEdit(userId, imageId, 1, turn)).toEqual({ ok: true, version: 5 });
  });
});
