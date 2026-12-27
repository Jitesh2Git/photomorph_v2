"use client";

import Image from "next/image";
import Link from "next/link";
import { deleteImageAction } from "@/app/library/actions";
import AlbumCheckboxes from "@/components/library/album-checkboxes";
import ConfirmDelete from "@/components/library/confirm-delete";
import FavouriteButton from "@/components/library/favourite-button";
import RenameForm from "@/components/library/rename-form";
import TagsForm from "@/components/library/tags-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { LibraryAlbum } from "@/lib/albums";
import type { LibraryImage } from "@/lib/images";

type Props = { image: LibraryImage; albums: LibraryAlbum[]; onClose: () => void };

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const ImageDetails = ({ image, albums, onClose }: Props) => {
  const added = new Date(image.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-8 leading-normal">{image.title}</DialogTitle>
          <DialogDescription>
            {image.format.toUpperCase()} · {image.width} × {image.height}
            {image.bytes !== null && ` · ${formatBytes(image.bytes)}`} · Added {added}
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
        <Button asChild className="self-start">
          {/* Closed first: the library stays in memory behind the editor. */}
          <Link href={`/library/${image.id}`} onClick={onClose}>
            Open in editor
          </Link>
        </Button>
        <RenameForm id={image.id} title={image.title} />
        <TagsForm id={image.id} tags={image.tags} />
        <AlbumCheckboxes id={image.id} albumIds={image.albumIds} albums={albums} />
        <div className="flex items-center justify-between">
          <ConfirmDelete
            label="Delete image"
            heading="Delete this image?"
            description="The image and its versions are deleted for good."
            failure="The image couldn't be deleted. Try again."
            onDelete={() => deleteImageAction({ id: image.id })}
          />
          <FavouriteButton id={image.id} title={image.title} favourite={image.favourite} />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ImageDetails;
