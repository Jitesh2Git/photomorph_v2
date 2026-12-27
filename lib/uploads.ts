import "server-only";
import { z } from "zod";
import {
  deleteAsset,
  getAsset,
  isImageId,
  newPublicId,
  signUpload,
  uploadFromUrl,
  userFolder,
} from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import { HARD_STOP_MESSAGES } from "@/lib/hard-stop-rules";
import {
  ADMIN_CALLS_FOR_UPKEEP,
  ADMIN_CALLS_FOR_UPLOADS,
  getHardStop,
  hasAdminCalls,
  takeAdminCall,
} from "@/lib/hard-stops";
import { ALLOWED_FORMATS, MAX_IMAGE_BYTES, MAX_TITLE_LENGTH } from "@/lib/image-limits";
import { takeFromLimit } from "@/lib/rate-limits";
import { ImageModel } from "@/models/image";

export type Refusal = { ok: false; message: string };
const refuse = (message: string): Refusal => ({ ok: false, message });

const BUSY = "The app is busy right now. Try again in an hour.";

// May this user add an image now? Returns why not, or null. Counts towards the limits.
const checkMayUpload = async (userId: string) => {
  const stop = await getHardStop();
  if (stop) return refuse(HARD_STOP_MESSAGES[stop]);
  if (!(await hasAdminCalls(ADMIN_CALLS_FOR_UPLOADS))) return refuse(BUSY);

  if (!(await takeFromLimit(userId, "upload"))) {
    return refuse("You're uploading very fast. Try again in a few minutes.");
  }
  if (!(await takeFromLimit(userId, "upload-day"))) {
    return refuse("You've reached today's upload limit. Try again tomorrow.");
  }
  if (!(await takeFromLimit("app", "upload-day-everyone"))) {
    return refuse("The app has reached today's upload limit. Try again tomorrow.");
  }
  return null;
};

// Before an upload from the browser: a signed form for one file.
export const startUpload = async (userId: string, publicId = newPublicId(userId)) => {
  const refusal = await checkMayUpload(userId);
  if (refusal) return refusal;
  return { ok: true as const, ...signUpload(userId, publicId) };
};

// What the uploaded file really is, as Cloudinary reports it.
const assetSchema = z.object({
  public_id: z.string(),
  asset_folder: z.string(),
  format: z.enum(ALLOWED_FORMATS),
  bytes: z.number().int().min(1).max(MAX_IMAGE_BYTES),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
});

// Cloudinary rejects with `{ error: { http_code } }` from the Admin API, and with
// `{ http_code }` from the Upload API.
export const httpCode = (error: unknown) => {
  const found = error as { http_code?: number; error?: { http_code?: number } } | null;
  return found?.error?.http_code ?? found?.http_code;
};
const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

// The file name without its extension, as a first title.
export const titleFromFileName = (fileName: string) =>
  fileName
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
    .trim() || "Untitled";

const findSaved = async (userId: string, publicId: string) => {
  await getClient();
  return ImageModel.findOne({ ownerId: userId, publicId }, { _id: 1 }).lean();
};

// Checks what Cloudinary says about a file, and deletes the file if it breaks the rules.
export const checkOrDelete = async (userId: string, publicId: string, found: unknown) => {
  const asset = assetSchema.safeParse(found);
  if (
    asset.success &&
    asset.data.public_id === publicId &&
    asset.data.asset_folder === userFolder(userId)
  ) {
    return { ok: true as const, asset: asset.data };
  }
  await deleteAsset(publicId).catch(() => {
    throw new Error("Could not delete a refused upload from Cloudinary");
  });
  return refuse("Use a JPG, PNG, WebP or HEIC image up to 10 MB.");
};

// Looks up an uploaded file on Cloudinary and checks it. The caller makes sure that
// `publicId` is a name this app could have signed for this user.
export const checkUploaded = async (userId: string, publicId: string) => {
  if (!(await takeFromLimit(userId, "upload-check"))) {
    return refuse("You're uploading very fast. Try again in a few minutes.");
  }
  if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) return refuse(BUSY);

  let found: unknown;
  try {
    found = await getAsset(publicId);
  } catch (error) {
    if (httpCode(error) === 404) return refuse("Upload not found.");
    // Not the original error: Cloudinary's can hold the API secret.
    throw new Error("Could not read the upload from Cloudinary");
  }
  return checkOrDelete(userId, publicId, found);
};

const saveImage = async (userId: string, asset: z.infer<typeof assetSchema>, title: string) => {
  const { public_id: publicId, format, bytes, width, height } = asset;
  try {
    await getClient();
    const image = await ImageModel.create({
      ownerId: userId,
      publicId,
      format,
      bytes,
      width,
      height,
      title,
    });
    return { ok: true as const, imageId: image._id.toString() };
  } catch (error) {
    // The same upload was finished twice at the same moment: the other one saved it.
    const other = isDuplicate(error) ? await findSaved(userId, publicId) : null;
    if (other) return { ok: true as const, imageId: other._id.toString() };
    throw error;
  }
};

// After an upload: checks the file on Cloudinary and saves it as an image, or deletes it.
// Safe to repeat: finishing the same upload twice gives the same image.
export const finishUpload = async (userId: string, publicId: string, fileName: string) => {
  // Only a name this app could have signed for this user.
  if (!isImageId(userId, publicId)) {
    return refuse("Upload not found.");
  }

  const saved = await findSaved(userId, publicId);
  if (saved) return { ok: true as const, imageId: saved._id.toString() };

  const checked = await checkUploaded(userId, publicId);
  if (!checked.ok) return checked;
  return saveImage(userId, checked.asset, titleFromFileName(fileName));
};

// The last part of the address, as a first title: ".../beach%20day.jpg" is "beach day".
export const titleFromUrl = (url: string) => {
  const name = new URL(url).pathname.split("/").pop() ?? "";
  try {
    return titleFromFileName(decodeURIComponent(name));
  } catch {
    return titleFromFileName(name); // Not valid %-encoding: use it as it is.
  }
};

// Imports an image from a web address already checked by importUrlSchema. Cloudinary's
// answer comes straight to this server, so no second look through the Admin API.
export const importFromUrl = async (userId: string, url: string) => {
  const refusal = await checkMayUpload(userId);
  if (refusal) return refusal;

  const { href } = new URL(url);
  const publicId = newPublicId(userId);
  let found: unknown;
  try {
    found = await uploadFromUrl(userId, publicId, href);
  } catch (error) {
    // Cloudinary couldn't fetch the address, or what it found isn't an allowed image.
    if ([400, 404].includes(httpCode(error) ?? 0)) {
      return refuse(
        "No usable image at this address. It must open a JPG, PNG, WebP or HEIC image up to 10 MB.",
      );
    }
    // It may have arrived after a timeout, so remove it if it's there.
    await deleteAsset(publicId).catch(() => {});
    // Not the original error: Cloudinary's can hold the API secret.
    throw new Error("Could not import an image through Cloudinary");
  }
  const checked = await checkOrDelete(userId, publicId, found);
  if (!checked.ok) return checked;
  return saveImage(userId, checked.asset, titleFromUrl(href));
};
