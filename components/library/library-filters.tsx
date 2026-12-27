import { Heart } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import AlbumActions from "@/components/library/album-actions";
import NewAlbum from "@/components/library/new-album";
import { Button } from "@/components/ui/button";
import type { LibraryAlbum } from "@/lib/albums";
import { type LibraryQuery, libraryHref } from "@/lib/validation/library";

type LinkProps = { on: boolean; href: string; children: ReactNode };

// A link, so the filter is in the address. Following it again turns the filter off.
const FilterLink = ({ on, href, children }: LinkProps) => (
  <Button asChild size="sm" variant={on ? "default" : "outline"} className="max-w-full">
    <Link href={href} aria-current={on ? "true" : undefined}>
      {children}
    </Link>
  </Button>
);

type Props = { query: LibraryQuery; albums: LibraryAlbum[]; tags: string[] };

const LibraryFilters = ({ query, albums, tags }: Props) => {
  // Changing a filter starts again from the first page.
  const href = (changes: Partial<LibraryQuery>) =>
    libraryHref({ ...query, after: undefined, ...changes });
  const openAlbum = albums.find((album) => album.id === query.album);

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Albums" className="flex flex-wrap items-center gap-2">
        <FilterLink on={query.fav === "1"} href={href({ fav: query.fav ? undefined : "1" })}>
          <Heart aria-hidden />
          Favourites
        </FilterLink>
        {albums.map(({ id, name }) => (
          <FilterLink
            key={id}
            on={query.album === id}
            href={href({ album: query.album === id ? undefined : id })}
          >
            <span className="truncate">{name}</span>
          </FilterLink>
        ))}
        <NewAlbum />
      </nav>
      {openAlbum && <AlbumActions key={openAlbum.id} album={openAlbum} />}
      {tags.length > 0 && (
        <nav aria-label="Tags" className="flex flex-wrap items-center gap-2">
          {tags.map((tag) => (
            <FilterLink
              key={tag}
              on={query.tag === tag}
              href={href({ tag: query.tag === tag ? undefined : tag })}
            >
              <span className="truncate">#{tag}</span>
            </FilterLink>
          ))}
        </nav>
      )}
    </div>
  );
};

export default LibraryFilters;
