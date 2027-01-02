import "server-only";
import { deleteUserAssets } from "@/lib/cloudinary";
import { deleteCreditHistory } from "@/lib/credits";
import { getDb } from "@/lib/db";
import { ADMIN_CALLS_FOR_UPKEEP, takeAdminCall } from "@/lib/hard-stops";
import { AlbumModel } from "@/models/album";
import { ImageModel } from "@/models/image";

// Deletes everything a user owns, just before their account goes (lib/auth.ts). Cloudinary
// comes first: if it fails, the account and its records stay, and deleting again carries
// on from there. A new collection that holds a user's data must be added here.
export const deleteUserData = async (userId: string) => {
  // By folder, not from `images`, so files whose upload was never completed go too.
  let cursor: string | undefined;
  do {
    if (!(await takeAdminCall(ADMIN_CALLS_FOR_UPKEEP))) throw new Error("Admin API budget used");
    cursor = await deleteUserAssets(userId, cursor);
  } while (cursor);

  const db = await getDb();
  await ImageModel.deleteMany({ ownerId: userId });
  await AlbumModel.deleteMany({ ownerId: userId });
  await deleteCreditHistory(userId);
  // Counters are "<userId>|<action>". The id is letters and digits only (checked by
  // deleteUserAssets), so it's safe in a pattern.
  await db
    .collection<{ _id: string }>("user_rate_limits")
    .deleteMany({ _id: { $regex: `^${userId}\\|` } });
};
