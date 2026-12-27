"use client";

import Image from "next/image";
import { useState } from "react";
import FavouriteButton from "@/components/library/favourite-button";
import ImageDetails from "@/components/library/image-details";
import type { LibraryAlbum } from "@/lib/albums";
import type { LibraryImage } from "@/lib/images";

// The widest grid's first row: loaded at once, the rest as they scroll into view.
const FIRST_ROW = 5;

type Props = { images: LibraryImage[]; albums: LibraryAlbum[] };

const ImageGrid = ({ images, albums }: Props) => {
  const [openId, setOpenId] = useState<string | null>(null);
  // Looked up each time, so the details follow a rename and close after a delete.
  const open = images.find((image) => image.id === openId);

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {images.map((image, index) => (
          <li key={image.id} className="relative">
            <button
              type="button"
              onClick={() => setOpenId(image.id)}
              className="block w-full overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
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
            <div className="absolute top-2 right-2">
              <FavouriteButton id={image.id} title={image.title} favourite={image.favourite} />
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <ImageDetails key={open.id} image={open} albums={albums} onClose={() => setOpenId(null)} />
      )}
    </>
  );
};

export default ImageGrid;
