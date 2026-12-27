import "server-only";
import { getAuth } from "@/lib/auth";
import { deleteAsset, imageUrl, isAvatarId, newAvatarId } from "@/lib/cloudinary";
import { checkUploaded, startUpload } from "@/lib/uploads";

// `users.image` holds the Cloudinary name of the profile picture, not its address.
type UserPicture = { id: string; image?: string | null };

// The signed address of a user's picture, or null for none. A value that isn't one of the
// user's own pictures counts as none.
export const avatarUrl = ({ id, image }: UserPicture) => {
  if (!image || !isAvatarId(id, image)) return null;
  return imageUrl(image, {
    width: 160,
    height: 160,
    crop: "fill",
    gravity: "face",
    fetch_format: "auto",
    quality: "auto",
  });
};

// Straight to Better Auth's own store: lib/auth.ts refuses `image` in requests.
const setImage = async (user: UserPicture, image: string | null) => {
  const { internalAdapter } = await (await getAuth()).$context;
  await internalAdapter.updateUser(user.id, { image });
  if (!user.image || !isAvatarId(user.id, user.image)) return;
  // The change is saved, so a leftover file is no reason to fail. It goes with the account.
  await deleteAsset(user.image).catch(() => {
    console.error("Could not delete an old profile picture from Cloudinary");
  });
};

export const startAvatarUpload = (userId: string) => startUpload(userId, newAvatarId(userId));

// After the upload: checks the file and makes it the user's picture, or deletes it.
export const finishAvatarUpload = async (user: UserPicture, publicId: string) => {
  if (!isAvatarId(user.id, publicId)) {
    return { ok: false as const, message: "Upload not found." };
  }
  if (user.image === publicId) return { ok: true as const }; // Finished twice.

  const checked = await checkUploaded(user.id, publicId);
  if (!checked.ok) return checked;
  await setImage(user, publicId);
  return { ok: true as const };
};

export const removeAvatar = async (user: UserPicture) => {
  await setImage(user, null);
  return { ok: true as const };
};
