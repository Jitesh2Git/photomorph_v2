import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AvatarForm from "@/components/profile/avatar-form";
import ChangePasswordForm from "@/components/profile/change-password-form";
import DeleteAccount from "@/components/profile/delete-account";
import ProfileForm from "@/components/profile/profile-form";
import { avatarUrl } from "@/lib/avatars";
import { getCredits } from "@/lib/credits";
import { getUser } from "@/lib/session";

export const metadata: Metadata = { title: "Profile" };

// The page checks the session itself: proxy.ts redirects early, but it's only a
// convenience, never the guard.
const ProfileSections = async () => {
  const user = await getUser();
  if (!user) redirect("/sign-in");

  return (
    <>
      <AvatarForm name={user.name} avatarUrl={avatarUrl(user)} />
      <ProfileForm name={user.name} username={user.username ?? ""} />
      <ChangePasswordForm />
      <DeleteAccount credits={await getCredits(user.id)} />
    </>
  );
};

const ProfilePage = () => {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Account</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <ProfileSections />
      </Suspense>
    </div>
  );
};

export default ProfilePage;
