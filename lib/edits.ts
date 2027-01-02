import "server-only";
import type { ClientSession } from "mongodb";
import { Types } from "mongoose";
import { makePreview } from "@/lib/cloudinary";
import { getClient } from "@/lib/db";
import { HARD_STOP_MESSAGES } from "@/lib/hard-stop-rules";
import { getHardStop } from "@/lib/hard-stops";
import { MAX_VERSIONS } from "@/lib/image-limits";
import { takeFromLimit } from "@/lib/rate-limits";
import { type BasicEdit, buildBasicEdit } from "@/lib/transforms/basic";
import { findVersion } from "@/lib/versions";
import { type ImageFields, ImageModel } from "@/models/image";

const refuse = (message: string) => ({ ok: false as const, message });
const NOT_FOUND = refuse("Image not found.");
const TOO_MANY = refuse(`An image can have up to ${MAX_VERSIONS} versions.`);

type NewVersion = Pick<ImageFields["versions"][number], "op" | "params" | "transformation"> & {
  parent: number;
  // In credits; missing for a free edit.
  cost?: number;
  // An AI result's own file.
  publicId?: string;
  format?: ImageFields["format"];
  bytes?: number;
  width: number;
  height: number;
};

// Adds a version and makes it the current one. It's saved only if the image still has as
// many versions as when its number was chosen, so two edits at once can't share a number:
// the second one tries again with the next. With a `session` it's part of that transaction,
// and MongoDB makes the second one start again.
export const addVersion = async (
  userId: string,
  imageId: string,
  version: NewVersion,
  session?: ClientSession,
) => {
  await getClient();
  const mine = { _id: new Types.ObjectId(imageId), ownerId: new Types.ObjectId(userId) };
  for (;;) {
    const image = await ImageModel.findOne(mine, { "versions.n": 1 }, { session }).lean();
    if (!image) return NOT_FOUND;
    const count = image.versions.length;
    if (count >= MAX_VERSIONS) return TOO_MANY;
    const n = count + 1;
    const { modifiedCount } = await ImageModel.updateOne(
      { ...mine, versions: { $size: count } },
      { $push: { versions: { ...version, n } }, $set: { currentVersion: n } },
      { session },
    );
    if (modifiedCount === 1) return { ok: true as const, version: n };
  }
};

// Counts a basic edit or an export towards the daily limits. Returns why it can't be made,
// or null.
export const takeEdit = async (userId: string) => {
  if (!(await takeFromLimit(userId, "edit-day"))) {
    return refuse("You've reached today's limit for edits and exports. Try again tomorrow.");
  }
  if (!(await takeFromLimit("app", "edit-day-everyone"))) {
    return refuse("The app has reached today's limit for edits and exports. Try again tomorrow.");
  }
  return null;
};

// Saves a basic edit of version `from` as a new version. The edit must have been checked
// by basicEditSchema. No new file: the version is a transformation on the last one.
export const applyBasicEdit = async (
  userId: string,
  imageId: string,
  from: number,
  edit: BasicEdit,
) => {
  await getClient();
  const image = await ImageModel.findOne({ _id: imageId, ownerId: userId }).lean();
  if (!image) return NOT_FOUND;
  const source = findVersion(image, from);
  if (!source) return refuse("Version not found.");
  if (image.versions.length >= MAX_VERSIONS) return TOO_MANY;

  const built = buildBasicEdit(edit, source);
  if ("message" in built) return refuse(built.message);

  const stop = await getHardStop();
  if (stop) return refuse(HARD_STOP_MESSAGES[stop]);
  const refusal = await takeEdit(userId);
  if (refusal) return refusal;

  const transformation = [source.transformation, built.transformation].filter(Boolean).join("/");
  // Cloudinary makes the preview first, so a version that can't be shown is never saved.
  if (!(await makePreview(source.publicId, transformation))) {
    return refuse("The edit couldn't be made. Try again.");
  }
  return addVersion(userId, imageId, {
    op: edit.op,
    params: edit.params,
    transformation,
    parent: from,
    // Left out for the original file (scripts/db-setup/008-image-versions.mts).
    ...(source.publicId !== image.publicId && { publicId: source.publicId }),
    width: built.width,
    height: built.height,
  });
};
