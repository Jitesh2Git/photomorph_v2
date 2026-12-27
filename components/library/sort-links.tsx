import Link from "next/link";
import { Button } from "@/components/ui/button";
import { type LibraryQuery, libraryHref } from "@/lib/validation/library";

const SORTS = [
  { sort: "newest", label: "Newest" },
  { sort: "oldest", label: "Oldest" },
] as const;

// Links, so the order is in the address and survives a reload. Changing it starts again
// from the first page.
const SortLinks = ({ query }: { query: LibraryQuery }) => {
  return (
    <nav aria-label="Sort" className="flex gap-1">
      {SORTS.map(({ sort, label }) => (
        <Button key={sort} asChild size="sm" variant={query.sort === sort ? "secondary" : "ghost"}>
          <Link
            href={libraryHref({ ...query, sort, after: undefined })}
            aria-current={query.sort === sort ? "true" : undefined}
          >
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
};

export default SortLinks;
