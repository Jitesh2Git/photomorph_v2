import "server-only";
import { getDb } from "@/lib/db";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// The daily limits matter because Cloudinary's usage figure can be a day old, so one day of
// everything has to fit in the 5 credits left at the 80% stop (decision 0010): uploads with
// their thumbnails and previews 2, downloads 1, basic edits and exports 0.6, and 1.2 for AI
// edits.
const LIMITS = {
  upload: { max: 30, windowMs: 10 * MINUTE_MS },
  "upload-day": { max: 100, windowMs: DAY_MS },
  "upload-day-everyone": { max: 150, windowMs: DAY_MS },
  // Each check costs a Cloudinary Admin API call. Above `upload`, to allow for retries.
  "upload-check": { max: 45, windowMs: 10 * MINUTE_MS },
  // ZIPs and exports. Counted in megabytes, not uses.
  "zip-mb-day": { max: 500, windowMs: DAY_MS },
  "zip-mb-day-everyone": { max: 1000, windowMs: DAY_MS },
  // Basic edits and exports.
  "edit-day": { max: 100, windowMs: DAY_MS },
  "edit-day-everyone": { max: 200, windowMs: DAY_MS },
  // AI edits, counted in what they cost at Cloudinary (transformations), not uses.
  "ai-day": { max: 300, windowMs: DAY_MS },
  "ai-day-everyone": { max: 1000, windowMs: DAY_MS },
  // Shares 15 a month with production and local (MAX_BACKGROUND_REMOVALS in lib/ai-edits.ts).
  "background-remove-day-everyone": { max: 3, windowMs: DAY_MS },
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

// Takes back what takeFromLimit just counted, for something that didn't happen after all.
export const giveBackToLimit = async (who: string, action: keyof typeof LIMITS, amount = 1) => {
  await (await getDb())
    .collection<RateLimit>("user_rate_limits")
    .updateOne(
      { _id: `${who}|${action}`, expiresAt: { $gt: new Date() }, count: { $gte: amount } },
      { $inc: { count: -amount } },
    );
};
