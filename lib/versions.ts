import type { ImageFields } from "@/models/image";

// Where an image's versions live (decision 0010). An AI edit has a file of its own; a basic
// edit is a Cloudinary transformation on top of the last file.
type Versioned = Pick<
  ImageFields,
  "publicId" | "format" | "width" | "height" | "bytes" | "currentVersion" | "versions"
>;

// What's needed to show or edit version `n`, or null if there's no such version. Anything a
// version doesn't say is the same as the original upload.
export const findVersion = (image: Versioned, n: number) => {
  const version = image.versions.find((one) => one.n === n);
  if (!version) return null;
  const publicId = version.publicId ?? image.publicId;
  const transformation = version.transformation ?? null;
  // The version that made the file, which basic edits on top of it don't repeat.
  const file =
    publicId === image.publicId
      ? image
      : image.versions.find((one) => one.publicId === publicId && one.bytes);
  return {
    publicId,
    transformation,
    width: version.width ?? image.width,
    height: version.height ?? image.height,
    format: file?.format ?? image.format,
    // Nobody knows how big a basic edit is until it's exported.
    bytes: transformation ? null : (file?.bytes ?? null),
  };
};

// Whether version `n` has see-through parts because its background was removed. An uploaded
// PNG can have them too; only Cloudinary knows that.
export const isTransparent = (image: Versioned, n: number): boolean => {
  const version = image.versions.find((one) => one.n === n);
  if (!version || version.op === "original") return false;
  if (version.op === "background-remove") return true;
  // A JPG can't be see-through. Any other edit keeps what it started from.
  if (version.format === "jpg" || !version.parent || version.parent >= n) return false;
  return isTransparent(image, version.parent);
};

// Falls back to the original, so one odd record can't break the whole library.
export const currentVersionOf = (image: Versioned) => {
  const { publicId, width, height, format, bytes } = image;
  return (
    findVersion(image, image.currentVersion) ?? {
      publicId,
      transformation: null,
      width,
      height,
      format,
      bytes,
    }
  );
};

// Every file the image has on Cloudinary, the original first. They must all be deleted
// with it.
export const filesOf = (image: { publicId: string; versions: { publicId?: string | null }[] }) => [
  ...new Set([
    image.publicId,
    ...image.versions.flatMap(({ publicId }) => (publicId ? [publicId] : [])),
  ]),
];
