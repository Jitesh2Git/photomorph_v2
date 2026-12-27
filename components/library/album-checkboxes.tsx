"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setInAlbumAction } from "@/app/library/organise-actions";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { LibraryAlbum } from "@/lib/albums";

type Props = { id: string; albumIds: string[]; albums: LibraryAlbum[] };

// Each box saves as soon as it's ticked.
const AlbumCheckboxes = ({ id, albumIds, albums }: Props) => {
  const [message, setMessage] = useState("");
  const [, startChange] = useTransition();
  const [shown, change] = useOptimistic(
    albumIds,
    (current, { albumId, inAlbum }: { albumId: string; inAlbum: boolean }) =>
      inAlbum ? [...current, albumId] : current.filter((one) => one !== albumId),
  );

  const onChange = (albumId: string, inAlbum: boolean) =>
    startChange(async () => {
      change({ albumId, inAlbum });
      setMessage("");
      const result = await setInAlbumAction({ id, albumId, inAlbum }).catch(() => null);
      if (!result?.ok) setMessage(result?.message ?? "The change wasn't saved. Try again.");
    });

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium">Albums</legend>
      {albums.length === 0 && (
        <p className="text-muted-foreground">No albums yet. Make one with "New album".</p>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {albums.map((album) => (
          <Label key={album.id} className="font-normal">
            <Checkbox
              checked={shown.includes(album.id)}
              onCheckedChange={(checked) => onChange(album.id, checked === true)}
            />
            {album.name}
          </Label>
        ))}
      </div>
      {message && (
        <p role="alert" className="text-destructive">
          {message}
        </p>
      )}
    </fieldset>
  );
};

export default AlbumCheckboxes;
