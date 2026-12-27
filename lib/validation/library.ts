import { z } from "zod";
import { MAX_DELETE, MAX_TAG_LENGTH, MAX_TITLE_LENGTH, MAX_ZIP } from "@/lib/image-limits";

export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/);

// The library's address: ?album=…&tag=…&fav=1&sort=oldest&after=…
// Anyone can type an address, so a value that makes no sense is ignored, not an error.
export const libraryQuerySchema = z.object({
  album: objectIdSchema.optional().catch(undefined),
  tag: z.string().trim().toLowerCase().min(1).max(MAX_TAG_LENGTH).optional().catch(undefined),
  fav: z.literal("1").optional().catch(undefined),
  sort: z.enum(["newest", "oldest"]).catch("newest"),
  // The last image of the page before: its time in milliseconds, and its id.
  after: z
    .string()
    .regex(/^\d{1,14}-[a-f0-9]{24}$/)
    .optional()
    .catch(undefined),
});

export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

// The address of the library with these filters. Leaves out whatever is the default.
export const libraryHref = ({ album, tag, fav, sort, after }: Partial<LibraryQuery>) => {
  const params = new URLSearchParams();
  if (album) params.set("album", album);
  if (tag) params.set("tag", tag);
  if (fav) params.set("fav", fav);
  if (sort === "oldest") params.set("sort", sort);
  if (after) params.set("after", after);
  const query = params.toString();
  return query ? `/library?${query}` : "/library";
};

export const renameImageSchema = z.object({
  id: objectIdSchema,
  title: z
    .string()
    .trim()
    .min(1, "Enter a title")
    .max(MAX_TITLE_LENGTH, `Use ${MAX_TITLE_LENGTH} characters or fewer`),
});

export type RenameImageValues = z.infer<typeof renameImageSchema>;

export const goToVersionSchema = z.object({ id: objectIdSchema, n: z.number().int().min(1) });
export const deleteImagesSchema = z.array(objectIdSchema).min(1).max(MAX_DELETE);
export const zipImagesSchema = z.array(objectIdSchema).min(1).max(MAX_ZIP);
