import Image from "next/image";
import type { CSSProperties } from "react";

type Props = { src: string; alt: string; style?: CSSProperties };

// One version, filling its frame. unoptimized: Cloudinary already made it the right size.
const VersionPicture = ({ src, alt, style }: Props) => {
  return (
    <Image
      key={src}
      src={src}
      alt={alt}
      fill
      unoptimized
      loading="eager"
      draggable={false}
      className="object-contain"
      style={style}
    />
  );
};

export default VersionPicture;
