import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportVersion } from "@/lib/exports";

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  makeExport: vi.fn(),
  deleteExport: vi.fn(),
  getHardStop: vi.fn(),
  takeFromLimit: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getClient: async () => ({}) }));
vi.mock("@/lib/cloudinary", () => ({
  makeExport: mocks.makeExport,
  deleteExport: mocks.deleteExport,
}));
vi.mock("@/lib/hard-stops", () => ({
  ADMIN_CALLS_FOR_UPKEEP: 480,
  getHardStop: mocks.getHardStop,
  takeAdminCall: async () => true,
}));
vi.mock("@/lib/rate-limits", () => ({ takeFromLimit: mocks.takeFromLimit }));
vi.mock("@/models/image", () => ({
  ImageModel: { findOne: (filter: object) => ({ lean: async () => mocks.findOne(filter) }) },
}));

const userId = "a".repeat(24);
const imageId = "b".repeat(24);
const options = { format: "jpg" as const, quality: 80, longestSide: 10 };
const file = { url: "signed", width: 10, height: 5, bytes: 2.5 * 1024 * 1024 };
const run = (n: number) => exportVersion(userId, imageId, n, options);

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.findOne.mockResolvedValue({
    ...{ title: "Beach", publicId: "photo", format: "heic", width: 80, height: 60, bytes: 9 },
    versions: [
      { n: 1, op: "original" },
      { n: 2, op: "restore", publicId: "result", width: 40, height: 20, format: "jpg", bytes: 5 },
      { n: 3, op: "crop", publicId: "result", width: 20, height: 10, transformation: "c_crop" },
    ],
  });
  mocks.makeExport.mockResolvedValue(file);
  mocks.deleteExport.mockResolvedValue({});
  mocks.getHardStop.mockResolvedValue(null);
  mocks.takeFromLimit.mockResolvedValue(true);
});

describe("exportVersion", () => {
  it("exports the version asked for, from its own file with its edits", async () => {
    const result = await run(3);
    expect(result).toEqual({ ok: true, file: { ...file, format: "jpg", title: "Beach" } });
    const small = "c_limit,h_10,w_10/f_jpg,q_80";
    expect(mocks.makeExport).toHaveBeenLastCalledWith("result", `c_crop/${small}`, "jpg");
    await run(1);
    expect(mocks.makeExport).toHaveBeenLastCalledWith("photo", small, "jpg");
  });

  it("counts as an edit, and its size as a download", async () => {
    await run(1);
    expect(mocks.takeFromLimit.mock.calls).toEqual([
      [userId, "edit-day"],
      ["app", "edit-day-everyone"],
      [userId, "zip-mb-day", 3],
      ["app", "zip-mb-day-everyone", 3],
    ]);
  });

  it("makes nothing when it isn't allowed", async () => {
    mocks.getHardStop.mockResolvedValue("cloudinary");
    expect(await run(1)).toMatchObject({ ok: false });
    mocks.getHardStop.mockResolvedValue(null);
    for (const limit of ["edit-day", "edit-day-everyone"]) {
      mocks.takeFromLimit.mockImplementation(async (_, action) => action !== limit);
      expect(await run(1)).toMatchObject({ ok: false });
    }
    expect(await run(4)).toMatchObject({ ok: false, message: "Version not found." });
    expect(mocks.makeExport).not.toHaveBeenCalled();
  });

  it("deletes a file over the download limits, and gives no address for it", async () => {
    for (const limit of ["zip-mb-day", "zip-mb-day-everyone"]) {
      mocks.takeFromLimit.mockImplementation(async (_, action) => action !== limit);
      const result = await run(1);
      expect(result.ok).toBe(false);
      expect(result).not.toHaveProperty("file");
      const edits = "c_limit,h_10,w_10/f_jpg,q_80";
      expect(mocks.deleteExport).toHaveBeenLastCalledWith("photo", edits, "jpg");
    }
    mocks.takeFromLimit.mockResolvedValue(true);
    mocks.makeExport.mockResolvedValue(null);
    expect(await run(1)).toMatchObject({ ok: false });
    expect(mocks.deleteExport).toHaveBeenCalledTimes(2);
  });

  it("always looks for the image among the user's own", async () => {
    mocks.findOne.mockResolvedValue(null);
    expect(await run(1)).toEqual({ ok: false, message: "Image not found." });
    expect(mocks.findOne).toHaveBeenCalledWith({ _id: imageId, ownerId: userId });
    expect(mocks.takeFromLimit).not.toHaveBeenCalled();
  });
});
