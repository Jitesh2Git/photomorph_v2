"use client";

import { useState, useTransition } from "react";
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

type Props = {
  label: string;
  size?: "default" | "sm";
  disabled?: boolean;
  heading: string;
  description: string;
  failure: string;
  onDelete: () => Promise<{ ok: true } | { ok: false; message: string }>;
};

// A delete button that asks first. When it works, the page refreshes without the deleted
// thing, which takes this button (and its question) with it.
const ConfirmDelete = ({
  label,
  size,
  disabled,
  heading,
  description,
  failure,
  onDelete,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, startDelete] = useTransition();

  const onConfirm = () =>
    startDelete(async () => {
      setMessage("");
      try {
        const result = await onDelete();
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(failure);
      }
    });

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive"
          size={size}
          disabled={disabled}
          className="justify-self-start"
        >
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{heading}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={onConfirm}>
            {busy ? "Deleting…" : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default ConfirmDelete;
