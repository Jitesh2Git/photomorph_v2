import { beforeEach, describe, expect, it, vi } from "vitest";
import { finishUpload, startUpload, titleFromFileName } from "@/lib/uploads";

const userId = "a".repeat(24);
const folder = `local/users/${userId}`;
const publicId = `${folder}/11111111-2222-4333-8444-555555555555`;

const mocks = vi.hoisted(() => ({
  getAsset: vi.fn(),
  deleteAsset: vi.fn(),
  getHardStop: vi.fn(),
  hasAdminCalls: vi.fn(),
  takeAdminCall: vi.fn(),
  takeFromLimit: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getClient: async () => ({}) }));
vi.mock("@/lib/cloudinary", () => ({
  getAsset: mocks.getAsset,
  deleteAsset: mocks.deleteAsset,
  userFolder: (id: string) => `local/users/${id}`,
  newPublicId: () => "new-id",
  signUpload: (id: string, newId: string) => ({ url: "https://upload", fields: { id, newId } }),
}));
vi.mock("@/lib/hard-stops", () => ({
  ADMIN_CALLS_FOR_UPLOADS: 400,
  ADMIN_CALLS_FOR_UPKEEP: 480,
  getHardStop: mocks.getHardStop,
  hasAdminCalls: mocks.hasAdminCalls,
  takeAdminCall: mocks.takeAdminCall,
}));
vi.mock("@/lib/rate-limits", () => ({ takeFromLimit: mocks.takeFromLimit }));
vi.mock("@/models/image", () => ({
  ImageModel: {
    findOne: (...args: unknown[]) => ({ lean: () => mocks.findOne(...args) }),
    create: mocks.create,
  },
}));

const asset = {
  public_id: publicId,
  asset_folder: folder,
  format: "jpg",
  bytes: 1000,
  width: 80,
  height: 60,
};

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.getHardStop.mockResolvedValue(null);
  mocks.hasAdminCalls.mockResolvedValue(true);
  mocks.takeAdminCall.mockResolvedValue(true);
  mocks.takeFromLimit.mockResolvedValue(true);
  mocks.findOne.mockResolvedValue(null);
  mocks.getAsset.mockResolvedValue(asset);
  mocks.deleteAsset.mockResolvedValue({ result: "ok" });
  mocks.create.mockResolvedValue({ _id: "image-1" });
});

describe("startUpload", () => {
  it("returns a signed form", async () => {
    expect(await startUpload(userId)).toMatchObject({ ok: true, url: "https://upload" });
  });

  it("signs nothing at a hard stop, an empty call budget or a rate limit", async () => {
    mocks.getHardStop.mockResolvedValueOnce("cloudinary");
    expect(await startUpload(userId)).toMatchObject({ ok: false });
    expect(mocks.takeFromLimit).not.toHaveBeenCalled();

    mocks.hasAdminCalls.mockResolvedValueOnce(false);
    expect(await startUpload(userId)).toMatchObject({ ok: false });

    for (const blocked of ["upload", "upload-day", "upload-day-everyone"]) {
      mocks.takeFromLimit.mockImplementation(async (_who, action) => action !== blocked);
      expect(await startUpload(userId)).toMatchObject({ ok: false });
    }
  });
});

describe("finishUpload", () => {
  it("saves what Cloudinary reports", async () => {
    expect(await finishUpload(userId, publicId, "Beach.jpg")).toEqual({
      ok: true,
      imageId: "image-1",
    });
    expect(mocks.create).toHaveBeenCalledWith({
      ownerId: userId,
      publicId,
      format: "jpg",
      bytes: 1000,
      width: 80,
      height: 60,
      title: "Beach",
    });
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });

  it("deletes a file that breaks the rules", async () => {
    const wrong = [
      { format: "gif" },
      { bytes: 10 * 1024 * 1024 + 1 },
      { asset_folder: "somewhere/else" },
    ];
    for (const change of wrong) {
      mocks.deleteAsset.mockClear();
      mocks.getAsset.mockResolvedValueOnce({ ...asset, ...change });
      expect(await finishUpload(userId, publicId, "a.jpg")).toMatchObject({ ok: false });
      expect(mocks.deleteAsset).toHaveBeenCalledWith(publicId);
    }
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("never touches another user's upload", async () => {
    const theirs = publicId.replace(userId, "b".repeat(24));
    for (const id of [theirs, `${folder}/avatar`, `${folder}/../x`]) {
      expect(await finishUpload(userId, id, "a.jpg")).toMatchObject({ ok: false });
    }
    expect(mocks.getAsset).not.toHaveBeenCalled();
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });

  it("gives the same image when repeated", async () => {
    mocks.findOne.mockResolvedValueOnce({ _id: "image-1" });
    expect(await finishUpload(userId, publicId, "a.jpg")).toEqual({ ok: true, imageId: "image-1" });
    expect(mocks.getAsset).not.toHaveBeenCalled();

    mocks.create.mockRejectedValueOnce({ code: 11000 });
    mocks.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: "image-1" });
    expect(await finishUpload(userId, publicId, "a.jpg")).toEqual({ ok: true, imageId: "image-1" });
  });

  it("keeps the file when Cloudinary can't be read, and hides its error", async () => {
    mocks.getAsset.mockRejectedValueOnce({ error: { http_code: 404 } });
    expect(await finishUpload(userId, publicId, "a.jpg")).toMatchObject({ ok: false });
    mocks.getAsset.mockRejectedValueOnce({ error: { http_code: 500, message: "SECRET" } });
    await expect(finishUpload(userId, publicId, "a.jpg")).rejects.toThrow("Could not read");
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });
});

describe("titleFromFileName", () => {
  it("drops the extension and never ends up empty", () => {
    expect(titleFromFileName("My photo.v2.HEIC")).toBe("My photo.v2");
    expect(titleFromFileName(".jpg")).toBe("Untitled");
    expect(titleFromFileName("x".repeat(400))).toHaveLength(255);
  });
});
