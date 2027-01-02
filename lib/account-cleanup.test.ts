import { beforeEach, expect, it, vi } from "vitest";
import { deleteUserData } from "@/lib/account-cleanup";

const userId = "a".repeat(24);
const mocks = vi.hoisted(() => ({
  deleteUserAssets: vi.fn(),
  takeAdminCall: vi.fn(),
  deleteMany: vi.fn(),
  deleteCreditHistory: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/cloudinary", () => ({ deleteUserAssets: mocks.deleteUserAssets }));
vi.mock("@/lib/credits", () => ({ deleteCreditHistory: mocks.deleteCreditHistory }));
vi.mock("@/lib/hard-stops", () => ({
  ADMIN_CALLS_FOR_UPKEEP: 480,
  takeAdminCall: mocks.takeAdminCall,
}));
vi.mock("@/lib/db", () => ({
  getDb: async () => ({ collection: () => ({ deleteMany: mocks.deleteMany }) }),
}));
vi.mock("@/models/image", () => ({ ImageModel: { deleteMany: mocks.deleteMany } }));
vi.mock("@/models/album", () => ({ AlbumModel: { deleteMany: mocks.deleteMany } }));

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.takeAdminCall.mockResolvedValue(true);
});

it("deletes every batch of files, then the records", async () => {
  mocks.deleteUserAssets.mockResolvedValueOnce("more").mockResolvedValueOnce(undefined);
  await deleteUserData(userId);
  expect(mocks.deleteUserAssets.mock.calls).toEqual([
    [userId, undefined],
    [userId, "more"],
  ]);
  expect(mocks.takeAdminCall).toHaveBeenCalledTimes(2);
  expect(mocks.deleteMany).toHaveBeenCalledTimes(3);
  expect(mocks.deleteCreditHistory).toHaveBeenCalledWith(userId);
});

it("keeps the records when the files can't be deleted", async () => {
  mocks.deleteUserAssets.mockRejectedValueOnce(new Error("down"));
  await expect(deleteUserData(userId)).rejects.toThrow();
  mocks.takeAdminCall.mockResolvedValueOnce(false);
  await expect(deleteUserData(userId)).rejects.toThrow("budget");
  expect(mocks.deleteMany).not.toHaveBeenCalled();
  expect(mocks.deleteCreditHistory).not.toHaveBeenCalled();
});
