import "server-only";
import { getClient } from "@/lib/db";
import { MAX_ALBUMS } from "@/lib/image-limits";
import { AlbumModel } from "@/models/album";
import { ImageModel } from "@/models/image";

const NOT_FOUND = { ok: false as const, message: "Album not found." };
const NAME_TAKEN = { ok: false as const, message: "You already have an album with this name." };

const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

export const listAlbums = async (userId: string) => {
  await getClient();
  const albums = await AlbumModel.find({ ownerId: userId })
    .collation({ locale: "en", strength: 2 }) // The index's: sorted ignoring case.
    .sort({ name: 1 })
    .lean();
  return albums.map((album) => ({ id: album._id.toString(), name: album.name }));
};

export type LibraryAlbum = Awaited<ReturnType<typeof listAlbums>>[number];

export const createAlbum = async (userId: string, name: string) => {
  await getClient();
  if ((await AlbumModel.countDocuments({ ownerId: userId })) >= MAX_ALBUMS) {
    return { ok: false as const, message: `You can have up to ${MAX_ALBUMS} albums.` };
  }
  try {
    const album = await AlbumModel.create({ ownerId: userId, name });
    return { ok: true as const, albumId: album._id.toString() };
  } catch (error) {
    if (isDuplicate(error)) return NAME_TAKEN;
    throw error;
  }
};

export const renameAlbum = async (userId: string, id: string, name: string) => {
  await getClient();
  try {
    const { matchedCount } = await AlbumModel.updateOne(
      { _id: id, ownerId: userId },
      { name },
      { runValidators: true },
    );
    return matchedCount === 1 ? { ok: true as const } : NOT_FOUND;
  } catch (error) {
    if (isDuplicate(error)) return NAME_TAKEN;
    throw error;
  }
};

// The images stay: they only leave the album. They go first, so a failure halfway leaves
// an album that can be deleted again.
export const deleteAlbum = async (userId: string, id: string) => {
  await getClient();
  if (!(await AlbumModel.exists({ _id: id, ownerId: userId }))) return NOT_FOUND;
  await ImageModel.updateMany({ ownerId: userId, albumIds: id }, { $pull: { albumIds: id } });
  await AlbumModel.deleteOne({ _id: id, ownerId: userId });
  return { ok: true as const };
};
