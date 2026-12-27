// Limits for images and albums (LOCKED.md), shared by the forms, the server checks and
// the models. The database validators repeat them (scripts/db-setup/004 and 005):
// changing one here also needs a new setup step.
export const ALLOWED_FORMATS = ["jpg", "png", "webp", "heic"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_TITLE_LENGTH = 255;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;
export const MAX_ALBUM_NAME_LENGTH = 50;
// Only checked in lib/albums.ts: enough for anyone, and it keeps the page short.
export const MAX_ALBUMS = 50;
