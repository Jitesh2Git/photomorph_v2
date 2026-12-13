import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ChangePasswordForm from "@/components/profile/change-password-form";
import DeleteAccount from "@/components/profile/delete-account";
import ProfileForm from "@/components/profile/profile-form";
import { getAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };

// The page checks the session itself: proxy.ts redirects early, but it's only a
// convenience, never the guard.
const ProfileSections = async () => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");

  return (
    <>
      <ProfileForm name={session.user.name} username={session.user.username ?? ""} />
      <ChangePasswordForm />
      <DeleteAccount />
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
