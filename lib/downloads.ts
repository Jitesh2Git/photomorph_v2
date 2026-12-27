import "server-only";
import { getHardStop } from "@/lib/hard-stops";
import { takeFromLimit } from "@/lib/rate-limits";

const refuse = (message: string) => ({ ok: false as const, message });

// Are downloads paused? ZIPs and exports spend Cloudinary credits. Returns why, or null.
export const checkDownloadsOpen = async () => {
  const stop = await getHardStop();
  // A full database is no reason to stop a download.
  if (stop === "cloudinary") {
    return refuse("Downloads are paused: the app has used most of its free image quota.");
  }
  if (stop === "unknown") {
    return refuse("Downloads are unavailable right now. Try again in a minute.");
  }
  return null;
};

// Counts a download of this size towards the daily limits. Returns why it can't be made, or
// null.
export const takeDownload = async (userId: string, bytes: number) => {
  const megabytes = Math.ceil(bytes / (1024 * 1024));
  if (!(await takeFromLimit(userId, "zip-mb-day", megabytes))) {
    return refuse("That's more than you can still download today. Try again tomorrow.");
  }
  if (!(await takeFromLimit("app", "zip-mb-day-everyone", megabytes))) {
    return refuse("The app has reached today's download limit. Try again tomorrow.");
  }
  return null;
};
