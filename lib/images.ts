import "server-only";
import { Types, type UpdateQuery } from "mongoose";
import { deleteAsset, deleteAssets, imageUrl } from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import { ADMIN_CALLS_FOR_UPKEEP, getHardStop, takeAdminCall } from "@/lib/hard-stops";
import { takeFromLimit } from "@/lib/rate-limits";
import type { LibraryQuery } from "@/lib/validation/library";
import { AlbumModel } from "@/models/album";
import { type ImageFields, ImageModel } from "@/models/image";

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
      tags: image.tags,
      albumIds: image.albumIds.map(String),
      favourite: image.favourite,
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

// Every tag the user has used, for the filters.
export const listTags = async (userId: string): Promise<string[]> => {
  await getClient();
  const tags = await ImageModel.distinct("tags", { ownerId: userId });
  return tags.sort((a, b) => a.localeCompare(b));
};

// Someone else's image gets the same answer as one that doesn't exist.
const updateImage = async (userId: string, id: string, changes: UpdateQuery<ImageFields>) => {
  await getClient();
  const { matchedCount } = await ImageModel.updateOne({ _id: id, ownerId: userId }, changes, {
    runValidators: true,
  });
  return matchedCount === 1 ? { ok: true as const } : NOT_FOUND;
};

export const renameImage = (userId: string, id: string, title: string) =>
  updateImage(userId, id, { $set: { title } });

export const setFavourite = (userId: string, id: string, favourite: boolean) =>
  updateImage(userId, id, { $set: { favourite } });

export const setTags = (userId: string, id: string, tags: string[]) =>
  updateImage(userId, id, { $set: { tags } });

export const setInAlbum = async (userId: string, id: string, albumId: string, inAlbum: boolean) => {
  await getClient();
  // The album has to be the user's own too, not only the image.
  if (!(await AlbumModel.exists({ _id: albumId, ownerId: userId }))) {
    return { ok: false as const, message: "Album not found." };
  }
  return updateImage(
    userId,
    id,
    inAlbum ? { $addToSet: { albumIds: albumId } } : { $pull: { albumIds: albumId } },
  );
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

// Deletes up to MAX_DELETE images. Ids that aren't this user's are left out by the query.
// `deleted` can be above 0 when it failed: Cloudinary may delete only some of the files.
export const deleteImages = async (userId: string, ids: string[]) => {
  await getClient();
  const images = await ImageModel.find(
    { _id: { $in: ids }, ownerId: userId },
    { publicId: 1 },
  ).lean();
  if (images.length === 0) return { ok: false as const, message: "Images not found.", deleted: 0 };
  if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) {
    const message = "The app is busy right now. Try again in an hour.";
    return { ok: false as const, message, deleted: 0 };
  }

  // The files go first, as in deleteImage.
  const gone = await deleteAssets(images.map((image) => image.publicId)).catch(() => []);
  await ImageModel.deleteMany({ ownerId: userId, publicId: { $in: gone } });
  if (gone.length < images.length) {
    const message =
      gone.length === 0
        ? "The images couldn't be deleted. Try again."
        : "Some images couldn't be deleted. Try again.";
    return { ok: false as const, message, deleted: gone.length };
  }
  return { ok: true as const, deleted: gone.length };
};

// The signed addresses of up to MAX_ZIP originals. Downloads use up the same Cloudinary
// quota as uploads, so they have a hard stop and daily limits too.
export const getOriginals = async (userId: string, ids: string[]) => {
  const refuse = (message: string) => ({ ok: false as const, message });
  await getClient();
  const stop = await getHardStop();
  // A full database is no reason to stop a download.
  if (stop === "cloudinary") {
    return refuse("Downloads are paused: the app has used most of its free image quota.");
  }
  if (stop === "unknown")
    return refuse("Downloads are unavailable right now. Try again in a minute.");

  const images = await ImageModel.find({ _id: { $in: ids }, ownerId: userId }).lean();
  if (images.length === 0) return refuse("Images not found.");

  const bytes = images.reduce((sum, image) => sum + image.bytes, 0);
  const megabytes = Math.ceil(bytes / (1024 * 1024));
  if (!(await takeFromLimit(userId, "zip-mb-day", megabytes))) {
    return refuse("That's more than you can still download today. Try again tomorrow.");
  }
  if (!(await takeFromLimit("app", "zip-mb-day-everyone", megabytes))) {
    return refuse("The app has reached today's download limit. Try again tomorrow.");
  }
  return {
    ok: true as const,
    files: images.map(({ title, format, publicId, createdAt }) => ({
      title,
      format,
      url: imageUrl(publicId),
      createdAt: createdAt.toISOString(),
    })),
  };
};
