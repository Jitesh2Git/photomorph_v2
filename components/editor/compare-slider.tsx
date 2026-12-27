"use client";

import Image from "next/image";
import { useState } from "react";
import type { EditorVersion } from "@/lib/images";

// `before` is null when there's nothing to compare the current version with.
type Props = { title: string; before: EditorVersion | null; after: EditorVersion };

const CompareSlider = ({ title, before, after }: Props) => {
  // How much of the picture shows "before", from the left, in percent.
  const [share, setShare] = useState(50);
  const ratio = after.width / after.height;

  return (
    // Never taller than most of the screen.
    <figure
      className="mx-auto flex w-full flex-col gap-2"
      style={{ maxWidth: `calc(70dvh * ${ratio})` }}
    >
      <div
        className="relative w-full overflow-hidden rounded-lg bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        // The current version's shape.
        style={{ aspectRatio: ratio }}
      >
        <Image
          key={after.previewUrl}
          src={after.previewUrl}
          alt={title}
          fill
          unoptimized
          loading="eager"
          className="object-contain"
        />
        {before && (
          <>
            <div
              className="absolute inset-0 bg-muted"
              style={{ clipPath: `inset(0 ${100 - share}% 0 0)` }}
            >
              <Image
                key={before.previewUrl}
                src={before.previewUrl}
                alt={`${title}, version ${before.n}`}
                fill
                unoptimized
                loading="eager"
                className="object-contain"
              />
            </div>
            <div
              aria-hidden
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-background ring-1 ring-foreground/40"
              style={{ left: `${share}%` }}
            />
            {/* Covers the picture, so dragging anywhere moves the line. The arrow keys work too. */}
            <input
              type="range"
              min={0}
              max={100}
              value={share}
              onChange={(event) => setShare(event.target.valueAsNumber)}
              aria-label="Compare before and after"
              aria-valuetext={`${share}% before`}
              className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
            />
          </>
        )}
      </div>
      {before && (
        <figcaption className="flex justify-between gap-4 text-sm text-muted-foreground">
          <span>Before: version {before.n}</span>
          <span>After: version {after.n}</span>
        </figcaption>
      )}
    </figure>
  );
};

export default CompareSlider;
