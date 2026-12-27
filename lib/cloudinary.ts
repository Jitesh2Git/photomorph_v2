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

// Everything the browser needs to upload one file straight to Cloudinary. It must send
// `fields` unchanged: they're all covered by the signature, which lasts an hour.
export const signUpload = (userId: string, publicId: string) => {
  const folder = userFolder(userId);
  if (!publicId.startsWith(`${folder}/`)) throw new Error("publicId is outside the user's folder");

  const params = {
    allowed_formats: ALLOWED_FORMATS.join(","),
    asset_folder: folder,
    // One file per signature: it can't replace an image that was already checked.
    overwrite: false,
    public_id: publicId,
    timestamp: Math.floor(Date.now() / 1000),
    type: DELIVERY_TYPE,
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

// A signed URL that works only for exactly this image and transformation.
export const imageUrl = (publicId: string, transformation?: TransformationOptions) =>
  cloudinary.url(publicId, {
    type: DELIVERY_TYPE,
    sign_url: true,
    urlAnalytics: false,
    transformation,
  });

// Admin API: 500 calls an hour on the Free plan.
export const getAsset = (publicId: string) =>
  cloudinary.api.resource(publicId, { type: DELIVERY_TYPE });

// Upload API: no hourly limit. `invalidate` also clears the CDN's copies.
export const deleteAsset = (publicId: string) =>
  cloudinary.uploader.destroy(publicId, { type: DELIVERY_TYPE, invalidate: true });

// Admin API. Cloudinary deletes in batches and returns a cursor while there are more.
export const deleteUserAssets = async (userId: string) => {
  const prefix = `${userFolder(userId)}/`;
  let cursor: string | undefined;
  do {
    const result = await cloudinary.api.delete_resources_by_prefix(prefix, {
      type: DELIVERY_TYPE,
      invalidate: true,
      next_cursor: cursor,
    });
    cursor = result.next_cursor;
  } while (cursor);
};

// Admin API. The account's usage over the last 30 days, both environments together.
export const getUsage = () => cloudinary.api.usage({ timeout: 5000 });
