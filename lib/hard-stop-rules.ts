// When the app stops itself before a free limit is reached (LOCKED.md). Plain rules,
// apart from the database and Cloudinary (lib/hard-stops.ts), so they're easy to test.
export const CLOUDINARY_STOP_PERCENT = 80;
export const STORAGE_STOP_BYTES = 450 * 1024 * 1024; // Atlas M0 holds 512 MB

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type Reading = { value?: number; checkedAt?: Date } | undefined;

// "unknown": there's no recent reading, so the app can't tell and stops to be safe.
export type HardStop = "cloudinary" | "storage" | "unknown";

const recentValue = (reading: Reading, now: Date) => {
  if (reading?.value === undefined || !reading.checkedAt) return undefined;
  return now.getTime() - reading.checkedAt.getTime() <= MAX_AGE_MS ? reading.value : undefined;
};

export const decideHardStop = (usage: Reading, storage: Reading, now: Date): HardStop | null => {
  const usedPercent = recentValue(usage, now);
  const usedBytes = recentValue(storage, now);
  if (usedPercent !== undefined && usedPercent >= CLOUDINARY_STOP_PERCENT) return "cloudinary";
  if (usedBytes !== undefined && usedBytes >= STORAGE_STOP_BYTES) return "storage";
  if (usedPercent === undefined || usedBytes === undefined) return "unknown";
  return null;
};

export const HARD_STOP_MESSAGES: Record<HardStop, string> = {
  cloudinary:
    "Uploads and edits are paused: the app has used most of its free image quota. Your images are safe.",
  storage:
    "New images and edits are paused: the app's free storage is almost full. Your images are safe.",
  unknown: "Uploads and edits are unavailable right now. Try again in a minute.",
};
