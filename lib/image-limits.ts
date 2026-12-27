// Limits for images and albums (LOCKED.md), shared by the forms, the server checks and
// the models. The database validators repeat them (scripts/db-setup/005 and 008):
// changing one here also needs a new setup step.
export const ALLOWED_FORMATS = ["jpg", "png", "webp", "heic"] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
// Cloudinary's Free plan makes nothing larger.
export const MAX_IMAGE_PIXELS = 25_000_000;
export const MAX_TITLE_LENGTH = 255;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;
export const MAX_VERSIONS = 50;
export const MAX_ALBUM_NAME_LENGTH = 50;
// How many selected images one request may delete (also Cloudinary's own limit), and
// how many go in one ZIP. App-only: no validator repeats them.
export const MAX_DELETE = 100;
export const MAX_ZIP = 20;
// Only checked in lib/albums.ts: enough for anyone, and it keeps the page short.
export const MAX_ALBUMS = 50;
