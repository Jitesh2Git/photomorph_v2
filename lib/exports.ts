import "server-only";
import { makeExport } from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import { checkDownloadsOpen, takeDownload } from "@/lib/downloads";
import { takeEdit } from "@/lib/edits";
import { type ExportOptions, planExport } from "@/lib/transforms/export";
import { findVersion } from "@/lib/versions";
import { ImageModel } from "@/models/image";

const refuse = (message: string) => ({ ok: false as const, message });

// Makes a file of version `n` and returns a signed address to download it from. The options
// must have been checked by exportSchema.
export const exportVersion = async (
  userId: string,
  imageId: string,
  n: number,
  options: ExportOptions,
) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: imageId, ownerId: userId }).lean();
  if (!image) return refuse("Image not found.");
  const source = findVersion(image, n);
  if (!source) return refuse("Version not found.");
  const plan = planExport(options, source);
  if ("message" in plan) return refuse(plan.message);

  const refusal = (await checkDownloadsOpen()) ?? (await takeEdit(userId));
  if (refusal) return refusal;

  const { format } = options;
  const edits = [source.transformation, plan.transformation].filter(Boolean).join("/");
  const file = await makeExport(source.publicId, edits, format);
  if (!file) return refuse("The file couldn't be made. Try again.");
  // Only now is its size known. The address isn't given out if it's over the limit.
  const tooMuch = await takeDownload(userId, file.bytes);
  if (tooMuch) return tooMuch;
  return { ok: true as const, file: { ...file, format, title: image.title } };
};
