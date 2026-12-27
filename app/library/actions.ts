"use server";

import { refresh } from "next/cache";
import { deleteImage, deleteImages, getOriginals, renameImage } from "@/lib/images";
import { getUserId } from "@/lib/session";
import { finishUpload, importFromUrl, startUpload } from "@/lib/uploads";
import {
  deleteImagesSchema,
  objectIdSchema,
  type RenameImageValues,
  renameImageSchema,
  zipImagesSchema,
} from "@/lib/validation/library";
import {
  completeUploadSchema,
  type ImportUrlValues,
  importUrlSchema,
  type UploadRequest,
  uploadRequestSchema,
} from "@/lib/validation/upload";

// Server actions are public endpoints: each one checks the session and its input itself.
const SIGNED_OUT = { ok: false as const, message: "Your session has ended. Sign in again." };

// Step 1 of an upload: returns the signed form the browser posts to Cloudinary.
export const requestUpload = async (input: UploadRequest) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const parsed = uploadRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid file" };
  }
  return startUpload(userId);
};

// Step 2, once Cloudinary has the file: checks it and adds it to the library.
export const completeUpload = async (input: { publicId: string; fileName: string }) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const parsed = completeUploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Upload not found." };
  const result = await finishUpload(userId, parsed.data.publicId, parsed.data.fileName);
  if (result.ok) refresh(); // The library page shows the new image.
  return result;
};

// Imports one image from a web address.
export const importImage = async (input: ImportUrlValues) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const parsed = importUrlSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid address" };
  }
  const result = await importFromUrl(userId, parsed.data.url);
  if (result.ok) refresh();
  return result;
};

export const renameImageAction = async (input: RenameImageValues) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const parsed = renameImageSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid title" };
  }
  const result = await renameImage(userId, parsed.data.id, parsed.data.title);
  if (result.ok) refresh();
  return result;
};

export const deleteImageAction = async (input: { id: string }) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const id = objectIdSchema.safeParse(input?.id);
  if (!id.success) return { ok: false as const, message: "Image not found." };
  const result = await deleteImage(userId, id.data);
  if (result.ok) refresh();
  return result;
};

export const deleteImagesAction = async (input: string[]) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const ids = deleteImagesSchema.safeParse(input);
  if (!ids.success) return { ok: false as const, message: "Images not found." };
  const result = await deleteImages(userId, ids.data);
  if (result.deleted > 0) refresh(); // Even if only some went.
  return result;
};

// What the browser needs to build a ZIP of these images' originals.
export const getOriginalsAction = async (input: string[]) => {
  const userId = await getUserId();
  if (!userId) return SIGNED_OUT;

  const ids = zipImagesSchema.safeParse(input);
  if (!ids.success) return { ok: false as const, message: "Images not found." };
  return getOriginals(userId, ids.data);
};
