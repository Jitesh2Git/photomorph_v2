import "server-only";
import { getDb } from "@/lib/db";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// The daily limits matter because Cloudinary's usage figure can be a day old: 300 uploads
// of up to 10 MB add at most 3 GB (3 credits), and ZIP downloads 2 GB (2 credits): together
// the 5 credits left at the 80% stop.
const LIMITS = {
  upload: { max: 30, windowMs: 10 * MINUTE_MS },
  "upload-day": { max: 100, windowMs: DAY_MS },
  "upload-day-everyone": { max: 300, windowMs: DAY_MS },
  // Each check costs a Cloudinary Admin API call. Above `upload`, to allow for retries.
  "upload-check": { max: 45, windowMs: 10 * MINUTE_MS },
  // Counted in megabytes, not uses.
  "zip-mb-day": { max: 1000, windowMs: DAY_MS },
  "zip-mb-day-everyone": { max: 2000, windowMs: DAY_MS },
} as const;

type RateLimit = { _id: string; count: number; expiresAt: Date };

// Counts one use of `action` by `who` (a user id, or "app" for a limit everyone shares).
// `amount` is for limits that count something other than uses.
// Returns false, without counting it, if that would pass the limit. One atomic update, so
// requests at the same moment can't slip past.
export const takeFromLimit = async (who: string, action: keyof typeof LIMITS, amount = 1) => {
  const { max, windowMs } = LIMITS[action];
  if (amount > max) return false;
  const now = new Date();
  const open = { $gt: ["$expiresAt", now] };
  const before = await (await getDb()).collection<RateLimit>("user_rate_limits").findOneAndUpdate(
    { _id: `${who}|${action}` },
    [
      {
        $set: {
          count: {
            $cond: [
              open,
              {
                $cond: [{ $lte: ["$count", max - amount] }, { $add: ["$count", amount] }, "$count"],
              },
              amount,
            ],
          },
          expiresAt: { $cond: [open, "$expiresAt", new Date(now.getTime() + windowMs)] },
        },
      },
    ],
    { upsert: true, returnDocument: "before" },
  );
  return !before || before.expiresAt <= now || before.count <= max - amount;
};
