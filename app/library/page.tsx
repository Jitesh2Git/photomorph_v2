import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import ImageGrid from "@/components/library/image-grid";
import ImportForm from "@/components/library/import-form";
import LibraryFilters from "@/components/library/library-filters";
import SortLinks from "@/components/library/sort-links";
import Uploader from "@/components/library/uploader";
import { Button } from "@/components/ui/button";
import { listAlbums } from "@/lib/albums";
import { getLibraryPage, listTags } from "@/lib/images";
import { getUserId } from "@/lib/session";
import { libraryHref, libraryQuerySchema } from "@/lib/validation/library";

export const metadata: Metadata = { title: "Library" };

type SearchParams = PageProps<"/library">["searchParams"];

// Checks the session itself: proxy.ts redirects early, but it's never the guard.
const LibraryContent = async ({ searchParams }: { searchParams: SearchParams }) => {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");

  const query = libraryQuerySchema.parse(await searchParams);
  const [{ images, total, nextAfter }, albums, tags] = await Promise.all([
    getLibraryPage(userId, query),
    listAlbums(userId),
    listTags(userId),
  ]);
  const filtered = Boolean(query.album || query.tag || query.fav);

  return (
    <>
      <Uploader />
      <ImportForm />
      <section aria-label="Your images" className="flex flex-col gap-4">
        <LibraryFilters query={query} albums={albums} tags={tags} />
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">
            {total === 0
              ? filtered
                ? "No images match these filters."
                : "No images yet."
              : `${total} ${total === 1 ? "image" : "images"}`}
          </p>
          <div className="flex items-center gap-2">
            {filtered && (
              <Button asChild variant="ghost" size="sm">
                <Link href={libraryHref({ sort: query.sort })}>Clear filters</Link>
              </Button>
            )}
            {total > 1 && <SortLinks query={query} />}
          </div>
        </div>
        <ImageGrid images={images} albums={albums} />
        {(query.after || nextAfter) && (
          <nav aria-label="Pages" className="flex justify-between">
            {query.after ? (
              <Button asChild variant="outline">
                <Link href={libraryHref({ ...query, after: undefined })}>First page</Link>
              </Button>
            ) : (
              <span />
            )}
            {nextAfter && (
              <Button asChild variant="outline">
                <Link href={libraryHref({ ...query, after: nextAfter })}>Next page</Link>
              </Button>
            )}
          </nav>
        )}
      </section>
    </>
  );
};

const LibraryPage = ({ searchParams }: PageProps<"/library">) => {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Library</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <LibraryContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
};

export default LibraryPage;
