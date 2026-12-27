import { z } from "zod";
import { MAX_IMAGE_BYTES } from "@/lib/image-limits";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

// An early, friendly check in the browser and on the server. The real one reads the
// uploaded file from Cloudinary (lib/uploads.ts), since a browser can claim anything.
export const uploadRequestSchema = z
  .object({
    fileName: z.string().min(1).max(1000),
    size: z
      .number()
      .int()
      .min(1, "This file is empty")
      .max(MAX_IMAGE_BYTES, "Use a file up to 10 MB"),
    type: z.string().max(100),
  })
  // Some browsers don't know HEIC and send an empty type, so go by the name then.
  .refine(
    ({ fileName, type }) =>
      ALLOWED_TYPES.includes(type) || (type === "" && /\.(heic|heif)$/i.test(fileName)),
    { path: ["type"], message: "Use a JPG, PNG, WebP or HEIC image" },
  );

export type UploadRequest = z.infer<typeof uploadRequestSchema>;

export const completeUploadSchema = z.object({
  publicId: z.string().min(1).max(200),
  fileName: z.string().max(1000),
});

export const completeAvatarSchema = completeUploadSchema.pick({ publicId: true });

export const importUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Paste an image address")
    .max(2000, "This address is too long")
    .refine(
      (text) => {
        const url = URL.canParse(text) ? new URL(text) : null;
        if (!url) return false;
        // No "user:password@" part: it would be passed on to Cloudinary.
        return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
      },
      { message: "Use a full web address, starting with https://" },
    ),
});

export type ImportUrlValues = z.infer<typeof importUrlSchema>;
