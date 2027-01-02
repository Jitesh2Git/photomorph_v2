import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyAiEdit } from "@/lib/ai-edits";

const mocks = vi.hoisted(() => ({
  findOne: vi.fn(),
  makeAiFile: vi.fn(),
  getAsset: vi.fn(),
  getUsage: vi.fn(),
  deleteAsset: vi.fn(),
  addVersion: vi.fn(),
  getHardStop: vi.fn(),
  takeAdminCall: vi.fn(),
  takeFromLimit: vi.fn(),
  giveBackToLimit: vi.fn(),
  getCredits: vi.fn(),
  spendCredits: vi.fn(),
  abortTransaction: vi.fn(),
}));

const userId = "a".repeat(24);
const imageId = "b".repeat(24);
const folder = `local/users/${userId}`;
const fileId = `${folder}/edit-new`;

vi.mock("server-only", () => ({}));
const session = {
  withTransaction: (work: () => unknown) => work(),
  abortTransaction: mocks.abortTransaction,
};
vi.mock("@/lib/db", () => ({
  getClient: async () => ({ withSession: (work: (one: object) => unknown) => work(session) }),
}));
vi.mock("@/lib/credits", () => ({
  getCredits: mocks.getCredits,
  spendCredits: mocks.spendCredits,
}));
vi.mock("@/lib/cloudinary", () => ({
  ...{ makeAiFile: mocks.makeAiFile, getAsset: mocks.getAsset, getUsage: mocks.getUsage },
  deleteAsset: mocks.deleteAsset,
  newEditId: () => fileId,
  userFolder: () => folder,
}));
vi.mock("@/lib/edits", () => ({ addVersion: mocks.addVersion }));
vi.mock("@/lib/hard-stops", () => ({
  ADMIN_CALLS_FOR_UPKEEP: 480,
  ADMIN_CALLS_FOR_UPLOADS: 400,
  getHardStop: mocks.getHardStop,
  takeAdminCall: mocks.takeAdminCall,
}));
vi.mock("@/lib/rate-limits", () => ({
  takeFromLimit: mocks.takeFromLimit,
  giveBackToLimit: mocks.giveBackToLimit,
}));
vi.mock("@/models/image", () => ({
  ImageModel: { findOne: (filter: object) => ({ lean: async () => mocks.findOne(filter) }) },
}));

const cropped = { n: 2, op: "crop", parent: 1, transformation: "c_crop", width: 40, height: 30 };
const image = {
  ...{ publicId: "photo", format: "jpg", width: 80, height: 60, bytes: 9, currentVersion: 1 },
  versions: [{ n: 1, op: "original", transformation: null }, cropped],
};
const file = {
  ...{ public_id: fileId, asset_folder: folder, format: "jpg" },
  ...{ bytes: 5, width: 40, height: 30 },
};
const restore = { op: "restore" as const, params: {} };
const cutOut = { op: "background-remove" as const, params: {} };

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.findOne.mockResolvedValue(image);
  mocks.makeAiFile.mockResolvedValue(file);
  mocks.getAsset.mockResolvedValue(file);
  mocks.getUsage.mockResolvedValue({ cloudinary_ai: { usage: 4 } });
  mocks.deleteAsset.mockResolvedValue({ result: "ok" });
  mocks.addVersion.mockResolvedValue({ ok: true, version: 3 });
  mocks.getHardStop.mockResolvedValue(null);
  mocks.takeAdminCall.mockResolvedValue(true);
  mocks.takeFromLimit.mockResolvedValue(true);
  mocks.getCredits.mockResolvedValue(15);
  mocks.spendCredits.mockResolvedValue(true);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("applyAiEdit", () => {
  it("saves the result as a version with a file of its own", async () => {
    expect(await applyAiEdit(userId, imageId, 2, restore)).toEqual({ ok: true, version: 3 });
    const [owner, source, result] = mocks.makeAiFile.mock.calls[0] ?? [];
    expect(owner).toBe(userId);
    expect(source).toEqual({
      ...{ publicId: "photo", format: "jpg", edits: "c_crop", isOriginal: true },
    });
    expect(result).toMatchObject({ publicId: fileId, format: "jpg" });
    const version = {
      ...{ op: "restore", params: {}, parent: 2, transformation: null, publicId: fileId },
      ...{ width: 40, height: 30, format: "jpg", bytes: 5, cost: 2 },
    };
    expect(mocks.addVersion).toHaveBeenCalledWith(userId, imageId, version, session);
    // Paid in the same transaction as the version.
    const edit = { imageId, n: 3, op: "restore" };
    expect(mocks.spendCredits.mock.calls).toEqual([[session, userId, 2, edit]]);
    expect(mocks.takeFromLimit).toHaveBeenCalledWith(userId, "ai-day", 100);
    expect(mocks.takeFromLimit).toHaveBeenCalledWith("app", "ai-day-everyone", 100);
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });

  it("asks for a WebP only when the background is removed", async () => {
    await applyAiEdit(userId, imageId, 1, cutOut);
    expect(mocks.makeAiFile.mock.calls[0]?.[2]).toMatchObject({ format: "webp" });
    await applyAiEdit(userId, imageId, 1, { op: "upscale", params: {} });
    expect(mocks.makeAiFile.mock.calls[1]?.[2]).toMatchObject({ format: "jpg" });
  });

  it("asks Cloudinary for nothing past a hard stop or a limit", async () => {
    const refused = async () => (await applyAiEdit(userId, imageId, 1, cutOut)).ok === false;
    mocks.getHardStop.mockResolvedValueOnce("cloudinary");
    expect(await refused()).toBe(true);
    for (const blocked of ["ai-day", "ai-day-everyone", "background-remove-day-everyone"]) {
      mocks.takeFromLimit.mockImplementation(async (_who, action) => action !== blocked);
      expect(await refused()).toBe(true);
    }
    mocks.takeFromLimit.mockResolvedValue(true);
    for (const usage of [{ cloudinary_ai: { usage: 12 } }, {}, null]) {
      mocks.getUsage.mockResolvedValue(usage);
      expect(await refused()).toBe(true);
    }
    mocks.takeAdminCall.mockResolvedValue(false);
    expect(await refused()).toBe(true);
    expect(mocks.makeAiFile).not.toHaveBeenCalled();
  });

  it("finds only the user's own image, and an existing version", async () => {
    expect(await applyAiEdit(userId, imageId, 9, restore)).toMatchObject({ ok: false });
    expect(mocks.findOne).toHaveBeenCalledWith({ _id: imageId, ownerId: userId });
    mocks.findOne.mockResolvedValue(null);
    expect(await applyAiEdit(userId, imageId, 1, restore)).toMatchObject({ ok: false });
    expect(mocks.takeFromLimit).not.toHaveBeenCalled();
  });

  it.each([
    ["refused", { http_code: 400 }],
    ["broken", { http_code: 500 }],
  ])("a %s edit saves nothing and leaves no file", async (_, error) => {
    mocks.makeAiFile.mockRejectedValue(error);
    expect(await applyAiEdit(userId, imageId, 1, restore)).toMatchObject({ ok: false });
    expect(mocks.addVersion).not.toHaveBeenCalled();
    expect(mocks.deleteAsset).toHaveBeenCalledWith(fileId);
  });

  it("takes nothing from everyone's background removals once the user's limit is reached", async () => {
    mocks.takeFromLimit.mockImplementation(async (_who, action) => action !== "ai-day");
    expect(await applyAiEdit(userId, imageId, 1, cutOut)).toMatchObject({ ok: false });
    expect(mocks.takeFromLimit.mock.calls).toEqual([[userId, "ai-day", 75]]);
    expect(mocks.giveBackToLimit).not.toHaveBeenCalled();
  });

  it("gives the cost back when the background limit refuses", async () => {
    mocks.getUsage.mockResolvedValue({ cloudinary_ai: { usage: 12 } });
    expect(await applyAiEdit(userId, imageId, 1, cutOut)).toMatchObject({ ok: false });
    expect(mocks.giveBackToLimit.mock.calls).toEqual([
      [userId, "ai-day", 75],
      ["app", "ai-day-everyone", 75],
    ]);
  });

  it("says when the object to replace isn't found", async () => {
    mocks.makeAiFile.mockRejectedValue({ http_code: 400 });
    const replace = { op: "object-replace" as const, params: { from: "bee", to: "bird" } };
    const result = await applyAiEdit(userId, imageId, 1, replace);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("“bee”") });
  });

  it("replaces a background even when no removals are left", async () => {
    mocks.getUsage.mockResolvedValue({ cloudinary_ai: { usage: 15 } });
    const replace = { op: "background-replace" as const, params: {} };
    expect(await applyAiEdit(userId, imageId, 1, replace)).toMatchObject({ ok: true });
    expect(mocks.takeFromLimit.mock.calls).toEqual([
      [userId, "ai-day", 230],
      ["app", "ai-day-everyone", 230],
    ]);
  });

  it("deletes a result that breaks the rules, or that no version can use", async () => {
    mocks.makeAiFile.mockResolvedValueOnce({ ...file, bytes: 11 * 1024 * 1024 });
    expect(await applyAiEdit(userId, imageId, 1, restore)).toMatchObject({ ok: false });
    expect(mocks.addVersion).not.toHaveBeenCalled();
    mocks.addVersion.mockResolvedValue({ ok: false, message: "Image not found." });
    expect(await applyAiEdit(userId, imageId, 1, restore)).toMatchObject({ ok: false });
    mocks.addVersion.mockRejectedValue(new Error("database down"));
    mocks.findOne.mockResolvedValueOnce(image).mockResolvedValueOnce(null);
    await expect(applyAiEdit(userId, imageId, 1, restore)).rejects.toThrow("database down");
    expect(mocks.deleteAsset).toHaveBeenCalledTimes(3);
    expect(mocks.spendCredits).not.toHaveBeenCalled();
  });

  it("refuses an edit the user can't pay for, and counts it towards no limit", async () => {
    mocks.getCredits.mockResolvedValue(1);
    expect(await applyAiEdit(userId, imageId, 1, restore)).toEqual({
      ok: false,
      message: "This edit costs 2 credits and you have 1.",
    });
    expect(mocks.takeFromLimit).not.toHaveBeenCalled();
    expect(mocks.makeAiFile).not.toHaveBeenCalled();
    expect(await applyAiEdit(userId, imageId, 1, { op: "upscale", params: {} })).toMatchObject({
      ok: true,
    });
  });

  it("undoes the version and deletes the file when the credits were spent meanwhile", async () => {
    mocks.spendCredits.mockResolvedValue(false);
    expect(await applyAiEdit(userId, imageId, 1, restore)).toMatchObject({
      ok: false,
      message: expect.stringContaining("It cost nothing."),
    });
    expect(mocks.abortTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.deleteAsset).toHaveBeenCalledWith(fileId);
  });

  it("keeps the file when the edit was saved although the connection broke", async () => {
    mocks.spendCredits.mockRejectedValue(new Error("connection lost"));
    const saved = { versions: [{ n: 1 }, { n: 7, publicId: fileId }] };
    mocks.findOne.mockResolvedValueOnce(image).mockResolvedValueOnce(saved);
    expect(await applyAiEdit(userId, imageId, 1, restore)).toEqual({ ok: true, version: 7 });
    // Nobody can tell: the file stays, and the user hears that something went wrong.
    mocks.findOne.mockResolvedValueOnce(image).mockRejectedValueOnce(new Error("still down"));
    await expect(applyAiEdit(userId, imageId, 1, restore)).rejects.toThrow("connection lost");
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });

  it.each([
    ["answers pending", () => mocks.makeAiFile.mockResolvedValue({ status: "pending" })],
    ["times out", () => mocks.makeAiFile.mockRejectedValue({ error: { http_code: 499 } })],
  ])("waits for the file when the call %s", async (_, setUp) => {
    vi.useFakeTimers();
    setUp();
    mocks.getAsset.mockRejectedValueOnce({ error: { http_code: 404 } });
    const result = applyAiEdit(userId, imageId, 1, restore);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await result).toEqual({ ok: true, version: 3 });
    expect(mocks.getAsset).toHaveBeenCalledTimes(2);
  });

  it("gives up after 100 seconds, and deletes the file in case it still came", async () => {
    vi.useFakeTimers();
    mocks.makeAiFile.mockResolvedValue({ status: "pending" });
    mocks.getAsset.mockRejectedValue({ error: { http_code: 404 } });
    const result = applyAiEdit(userId, imageId, 1, restore);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(await result).toMatchObject({ ok: false });
    expect(mocks.deleteAsset).toHaveBeenCalledWith(fileId);
  });
});
