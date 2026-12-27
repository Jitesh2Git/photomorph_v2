import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteImage, deleteImages } from "@/lib/images";

const mocks = vi.hoisted(() => ({
  deleteAsset: vi.fn(),
  deleteAssets: vi.fn(),
  takeAdminCall: vi.fn(),
  images: vi.fn(),
  deleteOne: vi.fn(),
  deleteMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getClient: async () => ({}) }));
vi.mock("@/lib/cloudinary", () => ({
  deleteAsset: mocks.deleteAsset,
  deleteAssets: mocks.deleteAssets,
}));
vi.mock("@/lib/hard-stops", () => ({
  ADMIN_CALLS_FOR_UPKEEP: 480,
  takeAdminCall: mocks.takeAdminCall,
}));
vi.mock("@/lib/rate-limits", () => ({}));
vi.mock("@/models/album", () => ({}));
vi.mock("@/models/image", () => ({
  ImageModel: {
    findOne: () => ({ lean: async () => mocks.images()[0] ?? null }),
    find: () => ({ lean: async () => mocks.images() }),
    deleteOne: mocks.deleteOne,
    deleteMany: mocks.deleteMany,
  },
}));

const userId = "a".repeat(24);
// An image with this many AI results.
const image = (name: string, results = 0) => ({
  _id: name,
  publicId: name,
  versions: [
    { n: 1 },
    ...Array.from({ length: results }, (_, i) => ({ n: i + 2, publicId: `${name}-edit-${i}` })),
  ],
});

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.takeAdminCall.mockResolvedValue(true);
  mocks.deleteAsset.mockResolvedValue({ result: "ok" });
  mocks.deleteAssets.mockImplementation(async (files: string[]) => files);
});

describe("deleteImage", () => {
  it("deletes AI results with the original", async () => {
    mocks.images.mockReturnValue([image("a", 2)]);
    expect(await deleteImage(userId, "a")).toEqual({ ok: true });
    expect(mocks.deleteAssets).toHaveBeenCalledWith(["a", "a-edit-0", "a-edit-1"]);
    expect(mocks.deleteOne).toHaveBeenCalled();
  });

  it("keeps the image while any of its files is left", async () => {
    mocks.images.mockReturnValue([image("a", 2)]);
    mocks.deleteAssets.mockResolvedValue(["a", "a-edit-0"]);
    expect(await deleteImage(userId, "a")).toMatchObject({ ok: false });
    mocks.takeAdminCall.mockResolvedValue(false);
    expect(await deleteImage(userId, "a")).toMatchObject({ ok: false });
    expect(mocks.deleteOne).not.toHaveBeenCalled();
  });

  it("needs no Admin API call for an image that was never edited", async () => {
    mocks.images.mockReturnValue([image("a")]);
    expect(await deleteImage(userId, "a")).toEqual({ ok: true });
    expect(mocks.takeAdminCall).not.toHaveBeenCalled();
  });
});

describe("deleteImages", () => {
  const deletedIds = () => mocks.deleteMany.mock.calls[0]?.[0]._id.$in;

  it("sends at most 100 files per call", async () => {
    mocks.images.mockReturnValue([image("a", 49), image("b", 49), image("c", 9)]);
    expect(await deleteImages(userId, ["a", "b", "c"])).toEqual({ ok: true, deleted: 3 });
    expect(mocks.deleteAssets.mock.calls.map(([files]) => files.length)).toEqual([100, 10]);
    expect(deletedIds()).toEqual(["a", "b", "c"]);
  });

  it("removes only images whose files are all gone", async () => {
    mocks.images.mockReturnValue([image("a", 1), image("b", 1)]);
    mocks.deleteAssets.mockResolvedValue(["a", "a-edit-0", "b"]);
    expect(await deleteImages(userId, ["a", "b"])).toMatchObject({ ok: false, deleted: 1 });
    expect(deletedIds()).toEqual(["a"]);
  });

  it("stops when the hourly budget runs out", async () => {
    mocks.images.mockReturnValue([image("a", 49), image("b", 49), image("c")]);
    mocks.takeAdminCall.mockResolvedValueOnce(true).mockResolvedValue(false);
    expect(await deleteImages(userId, ["a", "b", "c"])).toMatchObject({
      ok: false,
      deleted: 2,
      message: "The app is busy right now. Try again in an hour.",
    });
    expect(deletedIds()).toEqual(["a", "b"]);
  });
});
