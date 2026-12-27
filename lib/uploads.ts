import "server-only";
import { z } from "zod";
import { deleteAsset, getAsset, newPublicId, signUpload, userFolder } from "@/lib/cloudinary";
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

// Before an upload: may this user upload now? If so, a signed form for one file.
export const startUpload = async (userId: string) => {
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
  return { ok: true as const, ...signUpload(userId, newPublicId(userId)) };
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

const isNotFound = (error: unknown) =>
  (error as { error?: { http_code?: number } } | null)?.error?.http_code === 404;
const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

// The file name without its extension, as a first title.
export const titleFromFileName = (fileName: string) =>
  fileName
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
    .trim() || "Untitled";

// After an upload: checks the file on Cloudinary and saves it as an image, or deletes it.
// Safe to repeat: finishing the same upload twice gives the same image.
export const finishUpload = async (userId: string, publicId: string, fileName: string) => {
  const folder = userFolder(userId);
  // Only a name this app could have signed for this user.
  if (!publicId.startsWith(`${folder}/`) || !/\/[0-9a-f-]{36}$/.test(publicId)) {
    return refuse("Upload not found.");
  }

  await getClient();
  const findSaved = () => ImageModel.findOne({ ownerId: userId, publicId }, { _id: 1 }).lean();
  const saved = await findSaved();
  if (saved) return { ok: true as const, imageId: saved._id.toString() };

  if (!(await takeFromLimit(userId, "upload-check"))) {
    return refuse("You're uploading very fast. Try again in a few minutes.");
  }
  if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) return refuse(BUSY);

  let found: unknown;
  try {
    found = await getAsset(publicId);
  } catch (error) {
    if (isNotFound(error)) return refuse("Upload not found.");
    // Not the original error: Cloudinary's can hold the API secret.
    throw new Error("Could not read the upload from Cloudinary");
  }

  const asset = assetSchema.safeParse(found);
  if (!asset.success || asset.data.public_id !== publicId || asset.data.asset_folder !== folder) {
    await deleteAsset(publicId).catch(() => {
      throw new Error("Could not delete a refused upload from Cloudinary");
    });
    return refuse("Use a JPG, PNG, WebP or HEIC image up to 10 MB.");
  }

  const { format, bytes, width, height } = asset.data;
  try {
    const image = await ImageModel.create({
      ownerId: userId,
      publicId,
      format,
      bytes,
      width,
      height,
      title: titleFromFileName(fileName),
    });
    return { ok: true as const, imageId: image._id.toString() };
  } catch (error) {
    // The same upload was finished twice at the same moment: the other one saved it.
    const other = isDuplicate(error) ? await findSaved() : null;
    if (other) return { ok: true as const, imageId: other._id.toString() };
    throw error;
  }
};
