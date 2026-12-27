import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ImportForm from "@/components/library/import-form";
import Uploader from "@/components/library/uploader";
import { getClient } from "@/lib/db";
import { getUserId } from "@/lib/session";
import { ImageModel } from "@/models/image";

export const metadata: Metadata = { title: "Library" };

// Checks the session itself: proxy.ts redirects early, but it's never the guard.
const LibraryContent = async () => {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");

  await getClient();
  const count = await ImageModel.countDocuments({ ownerId: userId });

  return (
    <>
      <Uploader />
      <ImportForm />
      <p className="text-muted-foreground">
        {count === 0
          ? "No images yet."
          : `You have ${count} ${count === 1 ? "image" : "images"}. The grid to browse them is coming soon.`}
      </p>
    </>
  );
};

const LibraryPage = () => {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Library</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <LibraryContent />
      </Suspense>
    </div>
  );
};

export default LibraryPage;
