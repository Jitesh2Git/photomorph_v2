"use client";

import { useState, useTransition } from "react";
import { deleteImageAction } from "@/app/library/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

const DeleteImage = ({ id }: { id: string }) => {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, startDelete] = useTransition();

  // When it works, the page refreshes without the image and its details close.
  const onDelete = () =>
    startDelete(async () => {
      setMessage("");
      try {
        const result = await deleteImageAction({ id });
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage("The image couldn't be deleted. Try again.");
      }
    });

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="justify-self-start">
          Delete image
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this image?</AlertDialogTitle>
          <AlertDialogDescription>
            The image and its versions are deleted for good.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={onDelete}>
            {busy ? "Deleting…" : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteImage;
