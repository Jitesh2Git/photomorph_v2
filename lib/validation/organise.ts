import { z } from "zod";
import { MAX_ALBUM_NAME_LENGTH, MAX_TAG_LENGTH, MAX_TAGS } from "@/lib/image-limits";
import { objectIdSchema } from "@/lib/validation/library";

// "Beach, sun , beach" is ["beach", "sun"].
export const parseTags = (text: string) => [
  ...new Set(
    text
      .split(",")
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
  ),
];

export const tagsSchema = z.object({
  id: objectIdSchema,
  tags: z
    .string()
    .max(2000, "That's too long")
    .refine((text) => parseTags(text).length <= MAX_TAGS, `Use ${MAX_TAGS} tags or fewer`)
    .refine(
      (text) => parseTags(text).every((tag) => tag.length <= MAX_TAG_LENGTH),
      `Use ${MAX_TAG_LENGTH} characters or fewer for each tag`,
    ),
});

export type TagsValues = z.infer<typeof tagsSchema>;

export const favouriteSchema = z.object({ id: objectIdSchema, favourite: z.boolean() });

export const inAlbumSchema = z.object({
  id: objectIdSchema,
  albumId: objectIdSchema,
  inAlbum: z.boolean(),
});

const albumName = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(MAX_ALBUM_NAME_LENGTH, `Use ${MAX_ALBUM_NAME_LENGTH} characters or fewer`);

export const albumSchema = z.object({ name: albumName });
export const renameAlbumSchema = z.object({ id: objectIdSchema, name: albumName });
export const deleteAlbumSchema = z.object({ id: objectIdSchema });

export type AlbumValues = z.infer<typeof albumSchema>;
