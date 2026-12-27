import type { ReactNode } from "react";
import type { Size } from "@/lib/transforms/basic";

type Props = { size: Size; caption?: ReactNode; children: ReactNode };

// Holds a picture of this shape: as wide as it can be, but never taller than most of the
// screen.
const PictureFrame = ({ size, caption, children }: Props) => {
  const ratio = size.width / size.height;
  return (
    <figure
      className="mx-auto flex w-full flex-col gap-2 lg:col-start-1 lg:row-span-2 lg:row-start-2"
      style={{ maxWidth: `calc(70dvh * ${ratio})` }}
    >
      <div
        className="relative w-full overflow-hidden rounded-lg bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        style={{ aspectRatio: ratio }}
      >
        {children}
      </div>
      {caption}
    </figure>
  );
};

export default PictureFrame;
