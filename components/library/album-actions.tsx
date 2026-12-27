"use client";

import { useRouter } from "next/navigation";
import { deleteAlbumAction, renameAlbumAction } from "@/app/library/organise-actions";
import AlbumNameDialog from "@/components/library/album-name-dialog";
import ConfirmDelete from "@/components/library/confirm-delete";
import { Button } from "@/components/ui/button";
import type { LibraryAlbum } from "@/lib/albums";

// Shown while the library is filtered by this album.
const AlbumActions = ({ album }: { album: LibraryAlbum }) => {
  const router = useRouter();

  const onDelete = async () => {
    const result = await deleteAlbumAction({ id: album.id });
    if (result.ok) router.replace("/library");
    return result;
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AlbumNameDialog
        trigger={
          <Button variant="outline" size="sm">
            Rename album
          </Button>
        }
        heading="Rename album"
        description="Its images stay in it."
        name={album.name}
        onSave={({ name }) => renameAlbumAction({ id: album.id, name })}
      />
      <ConfirmDelete
        label="Delete album"
        size="sm"
        heading={`Delete the album "${album.name}"?`}
        description="Only the album is deleted. Its images stay in your library."
        failure="The album couldn't be deleted. Try again."
        onDelete={onDelete}
      />
    </div>
  );
};

export default AlbumActions;
