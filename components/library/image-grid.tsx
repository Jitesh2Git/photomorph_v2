"use client";

import Image from "next/image";
import { useState } from "react";
import ImageDetails from "@/components/library/image-details";
import type { LibraryImage } from "@/lib/images";

const ImageGrid = ({ images }: { images: LibraryImage[] }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  // Looked up each time, so the details follow a rename and close after a delete.
  const open = images.find((image) => image.id === openId);

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {images.map((image) => (
          <li key={image.id}>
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
                className="aspect-square w-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      {open && <ImageDetails key={open.id} image={open} onClose={() => setOpenId(null)} />}
    </>
  );
};

export default ImageGrid;
