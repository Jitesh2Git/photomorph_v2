"use client";

import Image from "next/image";
import DeleteImage from "@/components/library/delete-image";
import RenameForm from "@/components/library/rename-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { LibraryImage } from "@/lib/images";

type Props = { image: LibraryImage; onClose: () => void };

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const ImageDetails = ({ image, onClose }: Props) => {
  const added = new Date(image.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-8 leading-normal">{image.title}</DialogTitle>
          <DialogDescription>
            {image.format.toUpperCase()} · {image.width} × {image.height} ·{" "}
            {formatBytes(image.bytes)} · Added {added}
          </DialogDescription>
        </DialogHeader>
        <Image
          src={image.previewUrl}
          alt={image.title}
          width={image.width}
          height={image.height}
          unoptimized
          className="max-h-[50dvh] w-full rounded-lg bg-muted object-contain"
        />
        <RenameForm id={image.id} title={image.title} />
        <DeleteImage id={image.id} />
      </DialogContent>
    </Dialog>
  );
};

export default ImageDetails;
