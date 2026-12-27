import { beforeEach, describe, expect, it, vi } from "vitest";
import { avatarUrl, finishAvatarUpload, removeAvatar } from "@/lib/avatars";

const uuid = "11111111-2222-4333-8444-555555555555";
const id = "a".repeat(24);
const folder = `local/users/${id}`;
const picture = `${folder}/avatar-${uuid}`;
const older = picture.replace("1111", "9999");

const mocks = vi.hoisted(() => ({
  updateUser: vi.fn(),
  deleteAsset: vi.fn(),
  checkUploaded: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  getAuth: async () => ({ $context: { internalAdapter: { updateUser: mocks.updateUser } } }),
}));
vi.mock("@/lib/uploads", () => ({ checkUploaded: mocks.checkUploaded, startUpload: vi.fn() }));
vi.mock("@/lib/env", () => ({
  env: { CLOUDINARY_CLOUD_NAME: "c", CLOUDINARY_API_SECRET: "s", CLOUDINARY_ROOT: "local" },
}));
vi.mock("@/lib/cloudinary", async (original) => ({
  ...(await original<typeof import("@/lib/cloudinary")>()),
  deleteAsset: mocks.deleteAsset,
}));

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.checkUploaded.mockResolvedValue({ ok: true });
  mocks.deleteAsset.mockResolvedValue({ result: "ok" });
});

// Everything that isn't one of this user's own pictures.
const notTheirs = [
  "https://example.com/tracker.png",
  picture.replace(id, "b".repeat(24)),
  `${folder}/${uuid}`,
  `${folder}/avatar-x/../../${"b".repeat(24)}/avatar-${uuid}`,
  `${picture}/x`,
];

describe("avatarUrl", () => {
  it("signs the user's own picture and nothing else", () => {
    expect(avatarUrl({ id, image: picture })).toMatch(/\/authenticated\/s--.+avatar-/);
    expect(avatarUrl({ id })).toBeNull();
    for (const image of notTheirs) expect(avatarUrl({ id, image })).toBeNull();
  });
});

describe("finishAvatarUpload", () => {
  it("saves a checked picture, then deletes the old one", async () => {
    expect(await finishAvatarUpload({ id, image: older }, picture)).toEqual({ ok: true });
    expect(mocks.updateUser).toHaveBeenCalledWith(id, { image: picture });
    expect(mocks.deleteAsset).toHaveBeenCalledExactlyOnceWith(older);
  });

  it("changes nothing for a refused file or a name that isn't theirs", async () => {
    mocks.checkUploaded.mockResolvedValueOnce({ ok: false, message: "no" });
    expect(await finishAvatarUpload({ id }, picture)).toMatchObject({ ok: false });
    for (const publicId of notTheirs) {
      expect(await finishAvatarUpload({ id }, publicId)).toMatchObject({ ok: false });
    }
    expect(mocks.checkUploaded).toHaveBeenCalledTimes(1);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("keeps the picture when finished twice", async () => {
    expect(await finishAvatarUpload({ id, image: picture }, picture)).toEqual({ ok: true });
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
  });
});

describe("removeAvatar", () => {
  it("never deletes a file that isn't a picture of theirs", async () => {
    for (const image of notTheirs) await removeAvatar({ id, image });
    expect(mocks.deleteAsset).not.toHaveBeenCalled();
    await removeAvatar({ id, image: picture });
    expect(mocks.deleteAsset).toHaveBeenCalledExactlyOnceWith(picture);
    expect(mocks.updateUser).toHaveBeenLastCalledWith(id, { image: null });
  });
});
