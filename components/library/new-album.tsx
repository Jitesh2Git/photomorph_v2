"use client";

import { Plus } from "lucide-react";
import { createAlbumAction } from "@/app/library/organise-actions";
import AlbumNameDialog from "@/components/library/album-name-dialog";
import { Button } from "@/components/ui/button";

const NewAlbum = () => {
  return (
    <AlbumNameDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Plus aria-hidden />
          New album
        </Button>
      }
      heading="New album"
      description="Add images to it from their details."
      name=""
      onSave={createAlbumAction}
    />
  );
};

export default NewAlbum;
