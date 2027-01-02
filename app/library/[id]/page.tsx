import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import Editor from "@/components/editor/editor";
import { Button } from "@/components/ui/button";
import { getCredits } from "@/lib/credits";
import { getEditorImage } from "@/lib/images";
import { getUserId } from "@/lib/session";
import { objectIdSchema } from "@/lib/validation/library";

export const metadata: Metadata = { title: "Editor" };

// Also for the actions used here: an AI edit may take up to 100 seconds (lib/ai-edits.ts).
export const maxDuration = 120;

type Params = PageProps<"/library/[id]">["params"];

// Checks the session itself: proxy.ts redirects early, but it's never the guard.
const EditorContent = async ({ params }: { params: Params }) => {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");

  const id = objectIdSchema.safeParse((await params).id);
  const image = id.success ? await getEditorImage(userId, id.data) : null;
  // The same for an image that doesn't exist and someone else's.
  if (!image) notFound();

  return (
    <>
      <h1 className="font-heading text-3xl font-semibold tracking-tight break-words">
        {image.title}
      </h1>
      <Editor key={image.id} image={image} credits={await getCredits(userId)} />
    </>
  );
};

const EditorPage = ({ params }: PageProps<"/library/[id]">) => {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
      <Button asChild variant="outline" size="sm" className="self-start">
        <Link href="/library">Back to library</Link>
      </Button>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditorContent params={params} />
      </Suspense>
    </div>
  );
};

export default EditorPage;
