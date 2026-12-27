import "server-only";
import { Types } from "mongoose";
import { deleteAsset, imageUrl } from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import type { LibraryQuery } from "@/lib/validation/library";
import { ImageModel } from "@/models/image";

export const PAGE_SIZE = 40;

const NOT_FOUND = { ok: false as const, message: "Image not found." };

const cursorOf = (image: { _id: Types.ObjectId; createdAt: Date }) =>
  `${image.createdAt.getTime()}-${image._id}`;

// One page of a user's images. The filter always starts with the owner.
export const getLibraryPage = async (userId: string, query: LibraryQuery) => {
  await getClient();
  const filter = {
    ownerId: new Types.ObjectId(userId),
    ...(query.album && { albumIds: new Types.ObjectId(query.album) }),
    ...(query.tag && { tags: query.tag }),
    ...(query.fav && { favourite: true }),
  };

  // Newest first by default. The id settles the order of images saved in the same
  // millisecond, so no page skips or repeats one.
  const direction = query.sort === "oldest" ? 1 : -1;
  const next = query.sort === "oldest" ? "$gt" : "$lt";
  const [time, id] = query.after?.split("-") ?? [];
  const after = time && id ? { date: new Date(Number(time)), id: new Types.ObjectId(id) } : null;
  const page = after
    ? {
        ...filter,
        $or: [
          { createdAt: { [next]: after.date } },
          { createdAt: after.date, _id: { [next]: after.id } },
        ],
      }
    : filter;

  const [total, found] = await Promise.all([
    ImageModel.countDocuments(filter),
    // One more than a page, to know whether there's a next one.
    ImageModel.find(page)
      .sort({ createdAt: direction, _id: direction })
      .limit(PAGE_SIZE + 1)
      .lean(),
  ]);

  const shown = found.slice(0, PAGE_SIZE);
  const last = shown.at(-1);
  return {
    total,
    nextAfter: found.length > PAGE_SIZE && last ? cursorOf(last) : null,
    images: shown.map((image) => ({
      id: image._id.toString(),
      title: image.title,
      format: image.format,
      width: image.width,
      height: image.height,
      bytes: image.bytes,
      createdAt: image.createdAt.toISOString(),
      // Signed on the server; f_auto also turns HEIC into something every browser shows.
      thumbnailUrl: imageUrl(image.publicId, {
        width: 400,
        height: 400,
        crop: "fill",
        fetch_format: "auto",
        quality: "auto",
      }),
      previewUrl: imageUrl(image.publicId, {
        width: 1200,
        height: 1200,
        crop: "limit",
        fetch_format: "auto",
        quality: "auto",
      }),
    })),
  };
};

export type LibraryImage = Awaited<ReturnType<typeof getLibraryPage>>["images"][number];

// Someone else's image gets the same answer as one that doesn't exist.
export const renameImage = async (userId: string, id: string, title: string) => {
  await getClient();
  const { matchedCount } = await ImageModel.updateOne(
    { _id: id, ownerId: userId },
    { title },
    { runValidators: true },
  );
  return matchedCount === 1 ? { ok: true as const } : NOT_FOUND;
};

// The file goes first: if Cloudinary fails, the image stays and can be deleted again.
export const deleteImage = async (userId: string, id: string) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: id, ownerId: userId }, { publicId: 1 }).lean();
  if (!image) return NOT_FOUND;

  const answer = await deleteAsset(image.publicId).catch(() => null);
  // "not found": an earlier try already deleted the file.
  if (answer?.result !== "ok" && answer?.result !== "not found") {
    return { ok: false as const, message: "The image couldn't be deleted. Try again." };
  }
  await ImageModel.deleteOne({ _id: id, ownerId: userId });
  return { ok: true as const };
};
