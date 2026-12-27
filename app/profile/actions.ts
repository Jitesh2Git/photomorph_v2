"use server";

import { refresh } from "next/cache";
import { finishAvatarUpload, removeAvatar, startAvatarUpload } from "@/lib/avatars";
import { getUser } from "@/lib/session";
import {
  completeAvatarSchema,
  type UploadRequest,
  uploadRequestSchema,
} from "@/lib/validation/upload";

// Server actions are public endpoints: each one checks the session and its input itself.
const SIGNED_OUT = { ok: false as const, message: "Your session has ended. Sign in again." };

// Step 1: returns the signed form the browser posts to Cloudinary.
export const requestAvatarUpload = async (input: UploadRequest) => {
  const user = await getUser();
  if (!user) return SIGNED_OUT;

  const parsed = uploadRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid file" };
  }
  return startAvatarUpload(user.id);
};

// Step 2, once Cloudinary has the file.
export const completeAvatarUpload = async (input: { publicId: string }) => {
  const user = await getUser();
  if (!user) return SIGNED_OUT;

  const parsed = completeAvatarSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, message: "Upload not found." };
  const result = await finishAvatarUpload(user, parsed.data.publicId);
  if (result.ok) refresh(); // The header shows it too.
  return result;
};

export const removeAvatarAction = async () => {
  const user = await getUser();
  if (!user) return SIGNED_OUT;

  const result = await removeAvatar(user);
  refresh();
  return result;
};
