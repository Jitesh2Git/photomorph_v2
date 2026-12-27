import "server-only";
import { randomUUID } from "node:crypto";
import { v2 as cloudinary, type TransformationOptions } from "cloudinary";
import { env } from "@/lib/env";
import { ALLOWED_FORMATS } from "@/lib/image-limits";

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Private delivery: the original and every version of it need a signed URL.
const DELIVERY_TYPE = "authenticated";

// Everything a user owns lives under this folder. The id must come from the session.
// The check matters: deleteUserAssets deletes by this prefix.
export const userFolder = (userId: string) => {
  if (!/^[a-f0-9]{24}$/.test(userId)) throw new Error("Invalid user id");
  return `${env.CLOUDINARY_ROOT}/users/${userId}`;
};

export const newPublicId = (userId: string) => `${userFolder(userId)}/${randomUUID()}`;

// A profile picture's name can't be mistaken for a library image's, so finishing an upload
// as one never makes it the other too.
export const newAvatarId = (userId: string) => `${userFolder(userId)}/avatar-${randomUUID()}`;

// Whether `publicId` is exactly a name made above for this user, with nothing in between
// (like "../") that could lead to someone else's folder.
const isNamed = (publicId: string, start: string) =>
  publicId.startsWith(start) && /^[0-9a-f-]{36}$/.test(publicId.slice(start.length));
export const isImageId = (userId: string, publicId: string) =>
  isNamed(publicId, `${userFolder(userId)}/`);
export const isAvatarId = (userId: string, publicId: string) =>
  isNamed(publicId, `${userFolder(userId)}/avatar-`);

// What every upload is held to, whether the browser or this server sends it.
const uploadParams = (userId: string, publicId: string) => {
  const folder = userFolder(userId);
  if (!publicId.startsWith(`${folder}/`)) throw new Error("publicId is outside the user's folder");
  return {
    allowed_formats: ALLOWED_FORMATS.join(","),
    asset_folder: folder,
    // One file per signature: it can't replace an image that was already checked.
    overwrite: false,
    public_id: publicId,
    type: DELIVERY_TYPE,
  };
};

// Everything the browser needs to upload one file straight to Cloudinary. It must send
// `fields` unchanged: they're all covered by the signature, which lasts an hour.
export const signUpload = (userId: string, publicId: string) => {
  const params = {
    ...uploadParams(userId, publicId),
    timestamp: Math.floor(Date.now() / 1000),
  };
  return {
    url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: {
      ...params,
      api_key: env.CLOUDINARY_API_KEY,
      signature: cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET),
    },
  };
};

// Cloudinary fetches the image from `url` itself; this server never downloads it.
// The check matters: given anything but a web address, Cloudinary's library reads a file
// of that name from this server's disk and uploads it.
export const uploadFromUrl = (userId: string, publicId: string, url: string) => {
  if (!/^https?:\/\//.test(url)) throw new Error("Only http(s) addresses can be imported");
  const { allowed_formats, ...params } = uploadParams(userId, publicId);
  return cloudinary.uploader.upload(url, {
    ...params,
    allowed_formats: allowed_formats.split(","),
    timeout: 30_000,
  });
};

// A signed URL that works only for exactly this image and transformation.
export const imageUrl = (publicId: string, transformation?: TransformationOptions) =>
  cloudinary.url(publicId, {
    type: DELIVERY_TYPE,
    sign_url: true,
    urlAnalytics: false,
    transformation,
  });

// A large view of an image with these edits on it (or null for none). WebP, which also
// makes HEIC something every browser shows. With q_auto, Cloudinary may send a JPEG.
const previewOf = (edits: string | null) => ({
  raw_transformation: [edits, "c_limit,h_1200,w_1200", "f_webp,q_80"].filter(Boolean).join("/"),
});

// The address ends in ".webp" like the file makePreview makes: with another ending,
// Cloudinary would make (and count) it a second time.
export const previewUrl = (publicId: string, edits: string | null) =>
  cloudinary.url(publicId, {
    type: DELIVERY_TYPE,
    sign_url: true,
    urlAnalytics: false,
    format: "webp",
    transformation: previewOf(edits),
  });

// Makes the preview now. Returns false if Cloudinary can't make these edits. Upload API: no
// hourly limit.
export const makePreview = async (publicId: string, edits: string) => {
  const { eager } = await cloudinary.uploader
    .explicit(publicId, { type: DELIVERY_TYPE, eager: [previewOf(edits)], timeout: 30_000 })
    // Not the original error: Cloudinary's can hold the API secret.
    .catch(() => ({ eager: [] }));
  return eager?.length === 1 && eager[0].status !== "failed";
};

// Admin API: 500 calls an hour on the Free plan.
export const getAsset = (publicId: string) =>
  cloudinary.api.resource(publicId, { type: DELIVERY_TYPE });

// Upload API: no hourly limit. `invalidate` also clears the CDN's copies.
export const deleteAsset = (publicId: string) =>
  cloudinary.uploader.destroy(publicId, { type: DELIVERY_TYPE, invalidate: true });

// Admin API: one call for up to 100 files. Returns the ones that are gone, including any
// that were already.
export const deleteAssets = async (publicIds: string[]) => {
  const { deleted } = (await cloudinary.api.delete_resources(publicIds, {
    type: DELIVERY_TYPE,
    invalidate: true,
  })) as { deleted: Record<string, string> };
  return publicIds.filter((id) => deleted[id] === "deleted" || deleted[id] === "not_found");
};

// Admin API: one call. Deletes a batch of the user's files, and returns a cursor for the
// next call while there are more.
export const deleteUserAssets = async (userId: string, cursor?: string) => {
  const result = await cloudinary.api.delete_resources_by_prefix(`${userFolder(userId)}/`, {
    type: DELIVERY_TYPE,
    invalidate: true,
    next_cursor: cursor,
  });
  return result.next_cursor as string | undefined;
};

// Admin API. The account's usage over the last 30 days, both environments together.
export const getUsage = () => cloudinary.api.usage({ timeout: 5000 });
