import type { ImageFields } from "@/models/image";

// Where an image's versions live (decision 0010). An AI edit has a file of its own; a basic
// edit is a Cloudinary transformation on top of the last file.
type Versioned = Pick<
  ImageFields,
  "publicId" | "format" | "width" | "height" | "bytes" | "currentVersion" | "versions"
>;

// What's needed to show the image's current version. Anything a version doesn't say is the
// same as the original upload.
export const currentVersionOf = (image: Versioned) => {
  const version = image.versions.find(({ n }) => n === image.currentVersion);
  const publicId = version?.publicId ?? image.publicId;
  const transformation = version?.transformation ?? null;
  // The version that made the file, which basic edits on top of it don't repeat.
  const file =
    publicId === image.publicId
      ? image
      : image.versions.find((one) => one.publicId === publicId && one.bytes);
  return {
    publicId,
    transformation,
    width: version?.width ?? image.width,
    height: version?.height ?? image.height,
    format: file?.format ?? image.format,
    // Nobody knows how big a basic edit is until it's exported.
    bytes: transformation ? null : (file?.bytes ?? null),
  };
};

// Every file the image has on Cloudinary, the original first. They must all be deleted
// with it.
export const filesOf = (image: { publicId: string; versions: { publicId?: string | null }[] }) => [
  ...new Set([
    image.publicId,
    ...image.versions.flatMap(({ publicId }) => (publicId ? [publicId] : [])),
  ]),
];
