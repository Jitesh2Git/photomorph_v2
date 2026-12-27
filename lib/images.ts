import "server-only";
import { Types, type UpdateQuery } from "mongoose";
import { deleteAsset, deleteAssets, imageUrl, previewUrl } from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import { ADMIN_CALLS_FOR_UPKEEP, getHardStop, takeAdminCall } from "@/lib/hard-stops";
import { MAX_DELETE } from "@/lib/image-limits";
import { takeFromLimit } from "@/lib/rate-limits";
import { describeEdit } from "@/lib/transforms/describe";
import type { LibraryQuery } from "@/lib/validation/library";
import { currentVersionOf, filesOf, findVersion, isTransparent } from "@/lib/versions";
import { AlbumModel } from "@/models/album";
import { type ImageFields, ImageModel } from "@/models/image";

export const PAGE_SIZE = 40;

// All that's needed to know an image's files.
const FILES = { publicId: 1, versions: 1 };

const NOT_FOUND = { ok: false as const, message: "Image not found." };

const cursorOf = (image: { _id: Types.ObjectId; createdAt: Date }) =>
  `${image.createdAt.getTime()}-${image._id}`;

// Signed on the server; f_auto also turns HEIC into something every browser shows. The
// version's own edits come first, then the size to show it in.
const thumbnailUrl = ({ publicId, transformation }: ReturnType<typeof currentVersionOf>) => {
  const small = { width: 400, height: 400, crop: "fill", fetch_format: "auto", quality: "auto" };
  return imageUrl(
    publicId,
    transformation ? [{ raw_transformation: transformation }, small] : small,
  );
};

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
    images: shown.map((image) => {
      const current = currentVersionOf(image);
      return {
        id: image._id.toString(),
        title: image.title,
        format: current.format,
        width: current.width,
        height: current.height,
        bytes: current.bytes,
        createdAt: image.createdAt.toISOString(),
        tags: image.tags,
        albumIds: image.albumIds.map(String),
        favourite: image.favourite,
        thumbnailUrl: thumbnailUrl(current),
        previewUrl: previewUrl(current.publicId, current.transformation),
      };
    }),
  };
};

export type LibraryImage = Awaited<ReturnType<typeof getLibraryPage>>["images"][number];

// One image with all its versions, the oldest first, for the editor. Null when there's no
// such image, or it's someone else's.
export const getEditorImage = async (userId: string, id: string) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: id, ownerId: userId }).lean();
  if (!image) return null;
  return {
    id: image._id.toString(),
    title: image.title,
    currentVersion: image.currentVersion,
    versions: image.versions.flatMap(({ n, op, params, parent, createdAt }) => {
      const version = findVersion(image, n);
      if (!version) return [];
      return {
        n,
        parent: parent ?? null,
        label: describeEdit(op, params),
        createdAt: createdAt.toISOString(),
        width: version.width,
        height: version.height,
        transparent: isTransparent(image, n),
        previewUrl: previewUrl(version.publicId, version.transformation),
      };
    }),
  };
};

export type EditorVersion = NonNullable<
  Awaited<ReturnType<typeof getEditorImage>>
>["versions"][number];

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

// Goes back (or forward) to a version. The others stay, so nothing is lost.
export const goToVersion = async (userId: string, id: string, n: number) => {
  await getClient();
  const { matchedCount } = await ImageModel.updateOne(
    { _id: id, ownerId: userId, "versions.n": n },
    { $set: { currentVersion: n } },
  );
  return matchedCount === 1 ? { ok: true as const } : NOT_FOUND;
};

// Deletes files from Cloudinary, up to 100 per Admin API call, and returns the ones that
// are gone. Stops at the first call that fails or isn't allowed.
const deleteFiles = async (publicIds: string[]) => {
  const gone = new Set<string>();
  for (let start = 0; start < publicIds.length; start += MAX_DELETE) {
    if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) return { gone, busy: true };
    const group = publicIds.slice(start, start + MAX_DELETE);
    const deleted = await deleteAssets(group).catch(() => []);
    for (const publicId of deleted) gone.add(publicId);
    if (deleted.length < group.length) break;
  }
  return { gone, busy: false };
};

const BUSY = "The app is busy right now. Try again in an hour.";

// The files go first: if Cloudinary fails, the image stays and can be deleted again.
export const deleteImage = async (userId: string, id: string) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: id, ownerId: userId }, FILES).lean();
  if (!image) return NOT_FOUND;

  const failed = { ok: false as const, message: "The image couldn't be deleted. Try again." };
  const files = filesOf(image);
  if (files.length === 1) {
    // Most images: this call doesn't count towards the hourly budget.
    const answer = await deleteAsset(image.publicId).catch(() => null);
    // "not found": an earlier try already deleted the file.
    if (answer?.result !== "ok" && answer?.result !== "not found") return failed;
  } else {
    const { gone, busy } = await deleteFiles(files);
    if (busy) return { ok: false as const, message: BUSY };
    if (gone.size < files.length) return failed;
  }
  await ImageModel.deleteOne({ _id: id, ownerId: userId });
  return { ok: true as const };
};

// Deletes up to MAX_DELETE images. Ids that aren't this user's are left out by the query.
// `deleted` can be above 0 when it failed: Cloudinary may delete only some of the files.
export const deleteImages = async (userId: string, ids: string[]) => {
  await getClient();
  const images = await ImageModel.find({ _id: { $in: ids }, ownerId: userId }, FILES).lean();
  if (images.length === 0) return { ok: false as const, message: "Images not found.", deleted: 0 };

  // The files go first, as in deleteImage. An image goes once all of its files are gone.
  const { gone, busy } = await deleteFiles(images.flatMap(filesOf));
  const done = images.filter((image) => filesOf(image).every((file) => gone.has(file)));
  await ImageModel.deleteMany({ _id: { $in: done.map(({ _id }) => _id) }, ownerId: userId });
  if (done.length < images.length) {
    const failed =
      done.length === 0
        ? "The images couldn't be deleted. Try again."
        : "Some images couldn't be deleted. Try again.";
    return { ok: false as const, message: busy ? BUSY : failed, deleted: done.length };
  }
  return { ok: true as const, deleted: done.length };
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
