import { v2 as cloudinary } from "cloudinary";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deleteUserAssets,
  imageUrl,
  makeAiFile,
  makeExport,
  makePreview,
  newPublicId,
  previewUrl,
  signUpload,
  uploadFromUrl,
  userFolder,
} from "@/lib/cloudinary";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({
  env: {
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    CLOUDINARY_API_KEY: "123",
    CLOUDINARY_API_SECRET: "test-secret",
    CLOUDINARY_ROOT: "local",
  },
}));

const userId = "a".repeat(24);
const otherUserId = "b".repeat(24);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("userFolder", () => {
  it("is under the environment's root", () => {
    expect(userFolder(userId)).toBe(`local/users/${userId}`);
  });

  it("refuses anything that isn't a user id", () => {
    for (const bad of ["", "../prod", `${userId}/x`]) {
      expect(() => userFolder(bad)).toThrow("Invalid user id");
    }
  });
});

describe("signUpload", () => {
  it("signs every field except the API key", () => {
    const { url, fields } = signUpload(userId, newPublicId(userId));
    const { api_key, signature, ...signed } = fields;
    expect(url).toBe("https://api.cloudinary.com/v1_1/test-cloud/image/upload");
    expect(api_key).toBe("123");
    expect(signature).toBe(cloudinary.utils.api_sign_request(signed, "test-secret"));
    expect(signed).toMatchObject({
      allowed_formats: "jpg,png,webp,heic",
      asset_folder: `local/users/${userId}`,
      type: "authenticated",
    });
  });

  it("never returns the secret", () => {
    expect(JSON.stringify(signUpload(userId, newPublicId(userId)))).not.toContain("test-secret");
  });

  it("refuses another user's folder", () => {
    expect(() => signUpload(userId, newPublicId(otherUserId))).toThrow("outside");
  });
});

describe("uploadFromUrl", () => {
  it("never passes on anything but a web address", () => {
    const spy = vi.spyOn(cloudinary.uploader, "upload");
    for (const bad of ["/etc/passwd", ".env.local", "file:///etc/passwd"]) {
      expect(() => uploadFromUrl(userId, newPublicId(userId), bad)).toThrow("http(s)");
    }
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("imageUrl", () => {
  it("is signed, and the signature depends on the transformation", () => {
    const id = `local/users/${userId}/photo`;
    const signature = (url: string) => url.match(/\/image\/authenticated\/(s--[\w-]+--)\//)?.[1];
    const original = signature(imageUrl(id));
    const small = signature(imageUrl(id, { width: 400, crop: "fill" }));
    expect(original).toBeDefined();
    expect(small).toBeDefined();
    expect(small).not.toBe(original);
  });

  it("puts a version's own edits before the size it's shown in", () => {
    const url = imageUrl(`local/users/${userId}/photo`, [
      { raw_transformation: "c_crop,h_300,w_400/a_90" },
      { width: 400, crop: "fill" },
    ]);
    expect(url).toContain("/c_crop,h_300,w_400/a_90/c_fill,w_400/");
  });
});

describe("makePreview", () => {
  const id = `local/users/${userId}/photo`;
  const made = (...eager: object[]) =>
    vi.spyOn(cloudinary.uploader, "explicit").mockResolvedValue({ eager } as never);

  it("makes exactly the file previewUrl shows", async () => {
    const spy = made({ width: 1 });
    expect(await makePreview(id, "a_90")).toBe(true);
    const edits = "a_90/c_limit,h_1200,w_1200/f_webp,q_80";
    const asked = { type: "authenticated", eager: [{ raw_transformation: edits }] };
    expect(spy).toHaveBeenCalledWith(id, expect.objectContaining(asked));
    expect(previewUrl(id, "a_90")).toMatch(new RegExp(`/s--[\\w-]+--/${edits}/v1/${id}\\.webp$`));
    expect(previewUrl(id, null)).toContain("--/c_limit,h_1200,w_1200/f_webp,q_80/");
  });

  it("says no when Cloudinary refuses the edits or can't be reached", async () => {
    made({ status: "failed", reason: "Invalid width" });
    expect(await makePreview(id, "c_crop,w_abc")).toBe(false);
    made();
    expect(await makePreview(id, "a_90")).toBe(false);
    vi.spyOn(cloudinary.uploader, "explicit").mockRejectedValue({ message: "test-secret" });
    expect(await makePreview(id, "a_90")).toBe(false);
  });
});

describe("makeExport", () => {
  const id = `local/users/${userId}/photo`;
  const explicit = () => vi.spyOn(cloudinary.uploader, "explicit");

  it("gives the size and the signed address of exactly the file it made", async () => {
    const made = { width: 40, height: 30, bytes: 500 };
    const spy = explicit().mockResolvedValue({ eager: [made] } as never);
    const file = await makeExport(id, "a_90/f_png", "png");
    expect(spy).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        type: "authenticated",
        eager: [{ raw_transformation: "a_90/f_png" }],
      }),
    );
    expect(file).toMatchObject(made);
    expect(file?.url).toMatch(new RegExp(`/s--[\\w-]+--/a_90/f_png/v1/${id}\\.png$`));
  });

  it("gives nothing when Cloudinary fails, and keeps its error to itself", async () => {
    explicit().mockResolvedValue({ eager: [{ status: "failed" }] } as never);
    expect(await makeExport(id, "f_png", "png")).toBeNull();
    explicit().mockRejectedValue({ message: "test-secret" });
    expect(await makeExport(id, "f_png", "png")).toBeNull();
  });
});

describe("deleteUserAssets", () => {
  it("deletes only this user's prefix, and returns the next batch's cursor", async () => {
    const spy = vi
      .spyOn(cloudinary.api, "delete_resources_by_prefix")
      .mockResolvedValue({ next_cursor: "more" });
    expect(await deleteUserAssets(userId)).toBe("more");
    expect(spy.mock.calls[0]?.[0]).toBe(`local/users/${userId}/`);
    await deleteUserAssets(userId, "more");
    expect(spy.mock.calls[1]?.[1]).toMatchObject({ next_cursor: "more" });
  });
});

describe("isImageId and isAvatarId", () => {
  const mine = "a".repeat(24);
  const theirs = "b".repeat(24);

  it("accept only the names made for that user", async () => {
    const { isAvatarId, isImageId, newAvatarId, newPublicId } = await import("@/lib/cloudinary");
    const image = newPublicId(mine);
    const avatar = newAvatarId(mine);
    expect([isImageId(mine, image), isAvatarId(mine, avatar)]).toEqual([true, true]);
    expect([isImageId(mine, avatar), isAvatarId(mine, image)]).toEqual([false, false]);
    expect([isImageId(theirs, image), isAvatarId(theirs, avatar)]).toEqual([false, false]);
    const detour = newPublicId(theirs).replace(theirs, `${mine}/../${theirs}`);
    expect(isImageId(mine, detour)).toBe(false);
    // An AI result can't be finished as an upload: two images would share its file.
    const uuid = image.split("/").pop();
    expect(isImageId(mine, `local/users/${mine}/edit-${uuid}`)).toBe(false);
  });
});

describe("makeAiFile", () => {
  const publicId = `local/users/${userId}/edit-1`;
  const jpg = { publicId: "folder/photo", format: "jpg", edits: null, isOriginal: true };
  const wanted = { publicId, format: "webp" as const, transformation: "e_upscale", timeout: 1 };
  const run = async (source: Parameters<typeof makeAiFile>[1]) => {
    const spy = vi
      .spyOn(cloudinary.uploader, "upload")
      .mockResolvedValue({} as Awaited<ReturnType<typeof cloudinary.uploader.upload>>);
    await makeAiFile(userId, source, wanted);
    const [url, options] = spy.mock.calls.at(-1) ?? [];
    return { steps: String(url).match(/s--[^/]+--\/(.*?)\/?v1\//)?.[1], options };
  };

  it("allows only the format it asks for, or Cloudinary would keep the source's", async () => {
    const { options } = await run(jpg);
    expect(options).toMatchObject({
      ...{ public_id: publicId, type: "authenticated", overwrite: false },
      ...{ format: "webp", allowed_formats: ["webp"] },
      transformation: { raw_transformation: "e_upscale" },
    });
  });

  it("starts from the version's signed address, with its basic edits", async () => {
    expect((await run(jpg)).steps).toBe("q_90");
    expect((await run({ ...jpg, edits: "a_90" })).steps).toBe("a_90/q_90");
    expect((await run({ ...jpg, format: "heic" })).steps).toBe("f_jpg,q_90");
    expect((await run({ ...jpg, format: "png", edits: "a_90" })).steps).toBe("a_90");
    expect((await run({ ...jpg, isOriginal: false })).steps).toBe("");
  });
});
