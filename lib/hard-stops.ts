import "server-only";
import { z } from "zod";
import { getUsage } from "@/lib/cloudinary";
import { getDb } from "@/lib/db";
import { decideHardStop } from "@/lib/hard-stop-rules";

const CHECK_EVERY_MS = 10 * 60 * 1000;
const RETRY_AFTER_MS = 60 * 1000;

// Cloudinary's Admin API allows 500 calls an hour on the Free plan. Uploads stop at 400,
// which leaves room for deletes and usage checks.
const HOUR_MS = 60 * 60 * 1000;
export const ADMIN_CALLS_FOR_UPLOADS = 400;
export const ADMIN_CALLS_FOR_UPKEEP = 480;

type AppState = {
  _id: "cloudinary_usage" | "atlas_storage" | "admin_api";
  value?: number;
  checkedAt?: Date;
  nextCheckAt?: Date;
  windowStart?: Date;
  calls?: number;
};
type ReadingId = "cloudinary_usage" | "atlas_storage";

const appState = async () => (await getDb()).collection<AppState>("app_state");

// Counts one Admin API call in the current clock hour (when Cloudinary resets too).
// Returns false, without counting it, once `limit` calls have been made.
export const takeAdminCall = async (limit: number) => {
  const hour = new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS);
  const sameHour = { $eq: ["$windowStart", hour] };
  const before = await (await appState()).findOneAndUpdate(
    { _id: "admin_api" },
    [
      {
        $set: {
          windowStart: hour,
          calls: {
            $cond: [
              sameHour,
              { $cond: [{ $lt: ["$calls", limit] }, { $add: ["$calls", 1] }, "$calls"] },
              1,
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "before" },
  );
  if (before?.windowStart?.getTime() !== hour.getTime()) return true;
  return (before.calls ?? 0) < limit;
};

// Whether the current hour still has calls left under `limit`, without taking one.
export const hasAdminCalls = async (limit: number) => {
  const used = await (await appState()).findOne({ _id: "admin_api" });
  const thisHour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  return used?.windowStart?.getTime() !== thisHour || (used.calls ?? 0) < limit;
};

const usageSchema = z.object({ credits: z.object({ used_percent: z.number().min(0) }) });

const readers: Record<ReadingId, () => Promise<number>> = {
  // Percent of the 25 free credits used. Cloudinary's own figure can be a day old.
  cloudinary_usage: async () => {
    if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) throw new Error("Admin API budget used");
    return usageSchema.parse(await getUsage()).credits.used_percent;
  },
  // Bytes used. The larger of the data's real and compressed size, to be on the safe side.
  atlas_storage: async () => {
    const stats = await (await getDb()).stats();
    return Math.max(stats.dataSize, stats.storageSize) + stats.indexSize;
  },
};

// Cloudinary rejects with plain objects that can include the request's credentials,
// so only ever log the message.
const errorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  const message = (error as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof message === "string" ? message : "unknown error";
};

// Reads the value again if it's due. Of several requests at once, only the one that
// moves `nextCheckAt` does the work; the others use the last value.
const refresh = async (id: ReadingId, current: AppState | undefined) => {
  const now = Date.now();
  if (current?.nextCheckAt && current.nextCheckAt.getTime() > now) return current;

  const state = await appState();
  const due = { $lte: [{ $ifNull: ["$nextCheckAt", new Date(0)] }, new Date(now)] };
  const before = await state.findOneAndUpdate(
    { _id: id },
    [{ $set: { nextCheckAt: { $cond: [due, new Date(now + CHECK_EVERY_MS), "$nextCheckAt"] } } }],
    { upsert: true, returnDocument: "before" },
  );
  if (before?.nextCheckAt && before.nextCheckAt.getTime() > now) return before;

  try {
    const reading = { value: await readers[id](), checkedAt: new Date() };
    await state.updateOne({ _id: id }, { $set: reading });
    return reading;
  } catch (error) {
    console.error(`Hard stop check "${id}" failed: ${errorMessage(error)}`);
    await state.updateOne(
      { _id: id },
      { $set: { nextCheckAt: new Date(Date.now() + RETRY_AFTER_MS) } },
    );
    return before ?? undefined;
  }
};

// Why new images and AI edits must stop right now, or null when they may go ahead.
export const getHardStop = async () => {
  const saved = await (await appState())
    .find({ _id: { $in: ["cloudinary_usage", "atlas_storage"] } })
    .toArray();
  const [usage, storage] = await Promise.all(
    (["cloudinary_usage", "atlas_storage"] as const).map((id) =>
      refresh(
        id,
        saved.find((doc) => doc._id === id),
      ),
    ),
  );
  return decideHardStop(usage, storage, new Date());
};
