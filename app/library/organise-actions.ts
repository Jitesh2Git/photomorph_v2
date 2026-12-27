"use server";

import { createAlbum, deleteAlbum, renameAlbum } from "@/lib/albums";
import { setFavourite, setInAlbum, setTags } from "@/lib/images";
import { runAction } from "@/lib/run-action";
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

export const setFavouriteAction = async (input: { id: string; favourite: boolean }) =>
  runAction(favouriteSchema, input, (userId, { id, favourite }) =>
    setFavourite(userId, id, favourite),
  );

export const setTagsAction = async (input: TagsValues) =>
  runAction(tagsSchema, input, (userId, { id, tags }) => setTags(userId, id, parseTags(tags)));

export const setInAlbumAction = async (input: { id: string; albumId: string; inAlbum: boolean }) =>
  runAction(inAlbumSchema, input, (userId, { id, albumId, inAlbum }) =>
    setInAlbum(userId, id, albumId, inAlbum),
  );

export const createAlbumAction = async (input: AlbumValues) =>
  runAction(albumSchema, input, (userId, { name }) => createAlbum(userId, name));

export const renameAlbumAction = async (input: AlbumValues & { id: string }) =>
  runAction(renameAlbumSchema, input, (userId, { id, name }) => renameAlbum(userId, id, name));

export const deleteAlbumAction = async (input: { id: string }) =>
  runAction(deleteAlbumSchema, input, (userId, { id }) => deleteAlbum(userId, id));
