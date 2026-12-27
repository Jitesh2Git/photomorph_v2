import { z } from "zod";
import { MAX_IMAGE_PIXELS } from "@/lib/image-limits";
import type { Size } from "@/lib/transforms/basic";

// What an export can be, and the Cloudinary transformation it becomes. The editor uses the
// same checks to show the size and any problem while typing.
export const EXPORT_FORMATS = ["jpg", "png", "webp"] as const;
export const MIN_QUALITY = 10;
export const MAX_QUALITY = 100;
// WebP can't hold more.
const MAX_WEBP_SIDE = 16_383;

export const exportSchema = z.object({
  format: z.enum(EXPORT_FORMATS),
  // PNG has none: it keeps every detail.
  quality: z.number().int().min(MIN_QUALITY).max(MAX_QUALITY),
  // In pixels; null for the version's own size.
  longestSide: z
    .number("Type a whole number of pixels.")
    .int("Type a whole number of pixels.")
    .min(1, "Type a whole number of pixels.")
    .max(MAX_IMAGE_PIXELS)
    .nullable(),
});

export type ExportOptions = z.infer<typeof exportSchema>;

// Plans an export that exportSchema has checked, or says why it can't be made.
export const planExport = (
  { format, quality, longestSide }: ExportOptions,
  { width, height }: Size,
): (Size & { transformation: string }) | { message: string } => {
  const longest = Math.max(width, height);
  const side = longestSide ?? longest;
  if (side > longest) {
    return { message: `The longest side is ${longest} pixels. To enlarge it, use Resize first.` };
  }
  if (format === "webp" && side > MAX_WEBP_SIDE) {
    return { message: `A WebP can be up to ${MAX_WEBP_SIDE} pixels long. Choose a smaller size.` };
  }
  const scaled = (length: number) => Math.max(1, Math.round((length * side) / longest));
  // An upload can be larger than what Cloudinary makes.
  if (scaled(width) * scaled(height) > MAX_IMAGE_PIXELS) {
    return { message: "A file can have up to 25 megapixels. Choose a smaller size." };
  }
  const steps = [
    side < longest && `c_limit,h_${side},w_${side}`,
    format === "png" ? "f_png" : `f_${format},q_${quality}`,
  ];
  return {
    transformation: steps.filter(Boolean).join("/"),
    width: scaled(width),
    height: scaled(height),
  };
};
