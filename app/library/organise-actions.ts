"use server";

import { refresh } from "next/cache";
import type { z } from "zod";
import { createAlbum, deleteAlbum, renameAlbum } from "@/lib/albums";
import { setFavourite, setInAlbum, setTags } from "@/lib/images";
import { getUserId } from "@/lib/session";
import {
  type AlbumValues,
  albumSchema,
  deleteAlbumSchema,
  favouriteSchema,
  inAlbumSchema,
  parseTags,
  renameAlbumSchema,
  type TagsValues,
  tagsSchema,
} from "@/lib/validation/organise";

// What every action here does: check the session, check the input, do the work for that
// user, and refresh the page if it worked. (Not exported, so it's not an endpoint.)
const run = async <Schema extends z.ZodType, Result extends { ok: boolean }>(
  schema: Schema,
  input: unknown,
  work: (userId: string, values: z.output<Schema>) => Promise<Result>,
) => {
  const userId = await getUserId();
  if (!userId) return { ok: false as const, message: "Your session has ended. Sign in again." };

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const result = await work(userId, parsed.data);
  if (result.ok) refresh();
  return result;
};

export const setFavouriteAction = async (input: { id: string; favourite: boolean }) =>
  run(favouriteSchema, input, (userId, { id, favourite }) => setFavourite(userId, id, favourite));

export const setTagsAction = async (input: TagsValues) =>
  run(tagsSchema, input, (userId, { id, tags }) => setTags(userId, id, parseTags(tags)));

export const setInAlbumAction = async (input: { id: string; albumId: string; inAlbum: boolean }) =>
  run(inAlbumSchema, input, (userId, { id, albumId, inAlbum }) =>
    setInAlbum(userId, id, albumId, inAlbum),
  );

export const createAlbumAction = async (input: AlbumValues) =>
  run(albumSchema, input, (userId, { name }) => createAlbum(userId, name));

export const renameAlbumAction = async (input: AlbumValues & { id: string }) =>
  run(renameAlbumSchema, input, (userId, { id, name }) => renameAlbum(userId, id, name));

export const deleteAlbumAction = async (input: { id: string }) =>
  run(deleteAlbumSchema, input, (userId, { id }) => deleteAlbum(userId, id));
