"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import FavouriteButton from "@/components/library/favourite-button";
import ImageDetails from "@/components/library/image-details";
import SelectionBar from "@/components/library/selection-bar";
import { Button } from "@/components/ui/button";
import type { LibraryAlbum } from "@/lib/albums";
import type { LibraryImage } from "@/lib/images";

// The widest grid's first row: loaded at once, the rest as they scroll into view.
const FIRST_ROW = 5;

type Props = { images: LibraryImage[]; albums: LibraryAlbum[] };

const ImageGrid = ({ images, albums }: Props) => {
  const [openId, setOpenId] = useState<string | null>(null);
  // null: not selecting.
  const [ticked, setTicked] = useState<string[] | null>(null);
  const selecting = ticked !== null;

  // Looked up each time, so the details follow a rename and close after a delete.
  const open = images.find((image) => image.id === openId);
  // Only what's on the page now: nobody should delete an image they can't see.
  const selected = images.map((image) => image.id).filter((id) => ticked?.includes(id));

  const toggle = (id: string) =>
    setTicked(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);

  if (images.length === 0) return null;

  return (
    <>
      {selecting ? (
        <SelectionBar
          ids={selected}
          onSelectAll={() => setTicked(images.map((image) => image.id))}
          onDone={() => setTicked(null)}
        />
      ) : (
        <Button variant="outline" size="sm" className="self-start" onClick={() => setTicked([])}>
          Select images
        </Button>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {images.map((image, index) => {
          const isSelected = selected.includes(image.id);
          return (
            <li key={image.id} className="relative">
              <button
                type="button"
                onClick={() => (selecting ? toggle(image.id) : setOpenId(image.id))}
                aria-pressed={selecting ? isSelected : undefined}
                className="block w-full overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:ring-3 aria-pressed:ring-primary"
              >
                {/* unoptimized: Cloudinary already made it small, and Vercel's own image
                    optimisation has a free limit of its own. */}
                <Image
                  src={image.thumbnailUrl}
                  alt={image.title}
                  width={400}
                  height={400}
                  unoptimized
                  loading={index < FIRST_ROW ? "eager" : "lazy"}
                  className="aspect-square w-full object-cover"
                />
              </button>
              {selecting ? (
                isSelected && (
                  <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-primary p-1 text-primary-foreground">
                    <Check aria-hidden className="size-4" />
                  </span>
                )
              ) : (
                <div className="absolute top-2 right-2">
                  <FavouriteButton id={image.id} title={image.title} favourite={image.favourite} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {open && (
        <ImageDetails key={open.id} image={open} albums={albums} onClose={() => setOpenId(null)} />
      )}
    </>
  );
};

export default ImageGrid;
