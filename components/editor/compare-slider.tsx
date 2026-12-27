"use client";

import { useState } from "react";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import type { EditorVersion } from "@/lib/images";

// `before` is null when there's nothing to compare the current version with.
type Props = { title: string; before: EditorVersion | null; after: EditorVersion };

const CompareSlider = ({ title, before, after }: Props) => {
  // How much of the picture shows "before", from the left, in percent.
  const [share, setShare] = useState(50);

  return (
    <PictureFrame
      size={after}
      caption={
        before && (
          <figcaption className="flex justify-between gap-4 text-sm text-muted-foreground">
            <span>Before: version {before.n}</span>
            <span>After: version {after.n}</span>
          </figcaption>
        )
      }
    >
      <VersionPicture src={after.previewUrl} alt={title} />
      {before && (
        <>
          <div
            className="absolute inset-0 bg-muted"
            style={{ clipPath: `inset(0 ${100 - share}% 0 0)` }}
          >
            <VersionPicture src={before.previewUrl} alt={`${title}, version ${before.n}`} />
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
    </PictureFrame>
  );
};

export default CompareSlider;
