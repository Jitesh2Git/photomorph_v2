import "server-only";
import { z } from "zod";
import { deleteAsset, getAsset, getUsage, makeAiFile, newEditId } from "@/lib/cloudinary";
import { getCredits, spendCredits } from "@/lib/credits";
import { creditsText } from "@/lib/credits-text";
import { getClient } from "@/lib/db";
import { addVersion } from "@/lib/edits";
import { HARD_STOP_MESSAGES } from "@/lib/hard-stop-rules";
import { ADMIN_CALLS_FOR_UPKEEP, getHardStop, takeAdminCall } from "@/lib/hard-stops";
import { MAX_VERSIONS } from "@/lib/image-limits";
import { giveBackToLimit, takeFromLimit } from "@/lib/rate-limits";
import { type AiEdit, planAiEdit, priceOf } from "@/lib/transforms/ai";
import { checkOrDelete, httpCode } from "@/lib/uploads";
import { findVersion, isTransparent } from "@/lib/versions";
import { ImageModel } from "@/models/image";

const refuse = (message: string) => ({ ok: false as const, message });
const FAILED = refuse("The edit couldn't be made. Try again later.");

// The page allows 120 seconds (maxDuration): the call itself, then asking for the file.
const CALL_MS = 70_000;
const GIVE_UP_AFTER_MS = 100_000;
const ASK_EVERY_MS = 5_000;

// Cloudinary's add-on for this stops at 15 a month, for local and production together. Its
// figure can be late, so the app stops earlier.
const MAX_BACKGROUND_REMOVALS = 12;
const addOnSchema = z.object({ cloudinary_ai: z.object({ usage: z.number().min(0) }) });

const mayUseAddOn = async () => {
  if (!(await takeFromLimit("app", "background-remove-day-everyone"))) {
    return refuse(
      "The app has reached today's limit for removing backgrounds. Try again tomorrow.",
    );
  }
  // Without a figure, it stops to be safe.
  const usage = (await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))
    ? addOnSchema.safeParse(await getUsage().catch(() => null))
    : null;
  if (!usage?.success) return refuse("Removing backgrounds is unavailable right now.");
  if (usage.data.cloudinary_ai.usage >= MAX_BACKGROUND_REMOVALS) {
    return refuse("The app has used this month's background removals. Try again next month.");
  }
  return null;
};

// May this user run this AI edit now? Returns why not, or null. Counts towards the limits,
// and a failed edit isn't given back: Cloudinary may still charge for it. Credits are only
// looked at here; they're taken once the edit has worked.
const checkMayRun = async (userId: string, op: AiEdit["op"], cost: number) => {
  const stop = await getHardStop();
  if (stop) return refuse(HARD_STOP_MESSAGES[stop]);
  const price = priceOf(op);
  const credits = await getCredits(userId);
  if (credits < price) {
    return refuse(`This edit costs ${creditsText(price)} and you have ${credits}.`);
  }
  // The user's own limit goes first: once it's reached, clicking on can't use up the few
  // background removals that everyone shares.
  if (!(await takeFromLimit(userId, "ai-day", cost))) {
    return refuse("You've reached today's limit for AI edits. Try again tomorrow.");
  }
  if (!(await takeFromLimit("app", "ai-day-everyone", cost))) {
    await giveBackToLimit(userId, "ai-day", cost);
    return refuse("The app has reached today's limit for AI edits. Try again tomorrow.");
  }
  if (op === "background-remove") {
    const refusal = await mayUseAddOn();
    if (refusal) {
      // Cloudinary wasn't asked for anything.
      await giveBackToLimit(userId, "ai-day", cost);
      await giveBackToLimit("app", "ai-day-everyone", cost);
      return refusal;
    }
  }
  return null;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Asks for a slow edit's file until it's there. Null when it doesn't come in time.
const waitForFile = async (publicId: string, until: number) => {
  while (Date.now() + ASK_EVERY_MS < until) {
    await wait(ASK_EVERY_MS);
    if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) return null;
    const file = await getAsset(publicId).catch(() => null);
    if (file?.width) return file as unknown;
  }
  return null;
};

type Source = Parameters<typeof makeAiFile>[1];
type Wanted = Pick<Parameters<typeof makeAiFile>[2], "publicId" | "format" | "transformation">;

// What Cloudinary says about the finished file, or why there's none.
const makeFile = async (
  userId: string,
  source: Source,
  wanted: Wanted,
  ifRefused = "This edit doesn't work on this image. It may have transparent parts, or the result is too large.",
) => {
  const until = Date.now() + GIVE_UP_AFTER_MS;
  try {
    const file = await makeAiFile(userId, source, { ...wanted, timeout: CALL_MS });
    if (file.status !== "pending") return { ok: true as const, file: file as unknown };
  } catch (error) {
    const code = httpCode(error);
    if (code === 400) return refuse(ifRefused);
    // 499: our own timeout, 420: still working. Both files can still arrive.
    if (code !== 499 && code !== 420) return FAILED;
  }
  const file = await waitForFile(wanted.publicId, until);
  return file ? { ok: true as const, file } : refuse("The edit took too long. Try again later.");
};

type NewVersion = Parameters<typeof addVersion>[2] & { publicId: string };

// Adds the version and takes its price in one transaction: both happen, or neither.
const saveAndCharge = async (userId: string, imageId: string, version: NewVersion) => {
  const { op } = version;
  const price = priceOf(op as AiEdit["op"]);
  const client = await getClient();
  return client.withSession((session) =>
    session.withTransaction(async () => {
      const added = await addVersion(userId, imageId, { ...version, cost: price }, session);
      if (!added.ok) return added;
      if (!(await spendCredits(session, userId, price, { imageId, n: added.version, op }))) {
        // Undoes the version.
        await session.abortTransaction();
        return refuse(
          "Your credits were spent on something else while this edit ran, so it wasn't saved. It cost nothing.",
        );
      }
      return added;
    }),
  );
};

// The number of the version that uses this file, or null for none.
const versionWithFile = async (userId: string, imageId: string, publicId: string) => {
  const image = await ImageModel.findOne(
    { _id: imageId, ownerId: userId, "versions.publicId": publicId },
    { "versions.n": 1, "versions.publicId": 1 },
  ).lean();
  return image?.versions.find((version) => version.publicId === publicId)?.n ?? null;
};

// Runs an AI edit on version `from` and saves the result as a new version with a file of its
// own (decision 0010). The edit must have been checked by aiEditSchema.
export const applyAiEdit = async (userId: string, imageId: string, from: number, edit: AiEdit) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: imageId, ownerId: userId }).lean();
  if (!image) return refuse("Image not found.");
  const source = findVersion(image, from);
  if (!source) return refuse("Version not found.");
  if (image.versions.length >= MAX_VERSIONS) {
    return refuse(`An image can have up to ${MAX_VERSIONS} versions.`);
  }

  const { width, height, format, publicId: sourceId, transformation: edits } = source;
  const plan = planAiEdit(edit, { width, height, transparent: isTransparent(image, from) });
  if ("message" in plan) return refuse(plan.message);
  const refusal = await checkMayRun(userId, edit.op, plan.cost);
  if (refusal) return refusal;

  const publicId = newEditId(userId);
  // The new file belongs to no version until the end: whatever goes wrong, it's deleted.
  const discard = () => deleteAsset(publicId).catch(() => {});
  let version: NewVersion;
  try {
    const made = await makeFile(
      userId,
      { publicId: sourceId, format, edits, isOriginal: sourceId === image.publicId },
      { publicId, format: plan.format, transformation: plan.transformation },
      plan.ifRefused,
    );
    if (!made.ok) {
      await discard();
      return made;
    }
    const checked = await checkOrDelete(userId, publicId, made.file);
    if (!checked.ok) return refuse("The result is too large to save. Try a smaller image.");

    const { asset } = checked;
    version = {
      ...{ op: edit.op, params: edit.params, transformation: null, parent: from, publicId },
      ...{ width: asset.width, height: asset.height, format: asset.format, bytes: asset.bytes },
    };
  } catch (error) {
    await discard();
    throw error;
  }

  try {
    const added = await saveAndCharge(userId, imageId, version);
    // The image was deleted meanwhile, got its last version, or the credits ran out.
    if (!added.ok) await discard();
    return added;
  } catch (error) {
    // If the connection broke at the very end, the edit may be saved and paid for after all.
    const n = await versionWithFile(userId, imageId, publicId).catch(() => undefined);
    if (n) return { ok: true as const, version: n };
    // When that can't be read either, the file stays: an unused file is better than a paid
    // edit without its picture.
    if (n === null) await discard();
    throw error;
  }
};
