"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type AlbumValues, albumSchema } from "@/lib/validation/organise";

type Props = {
  trigger: ReactNode;
  heading: string;
  description: string;
  name: string;
  onSave: (values: AlbumValues) => Promise<{ ok: true } | { ok: false; message: string }>;
};

// One dialog for a new album's name and for renaming one.
const AlbumNameDialog = ({ trigger, heading, description, name, onSave }: Props) => {
  const [open, setOpen] = useState(false);
  const form = useForm<AlbumValues>({
    resolver: zodResolver(albumSchema),
    values: { name },
  });
  const busy = form.formState.isSubmitting;

  const onSubmit = async (values: AlbumValues) => {
    try {
      const result = await onSave(values);
      if (result.ok) {
        setOpen(false);
        form.reset();
      } else {
        form.setError("name", { message: result.message });
      }
    } catch {
      form.setError("name", { message: "The album wasn't saved. Try again." });
    }
  };

  const onOpenChange = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (!next) form.reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="album-name">Album name</FieldLabel>
                <Input
                  {...field}
                  id="album-name"
                  autoComplete="off"
                  disabled={busy}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />
          <Button type="submit" disabled={busy} className="self-end">
            {busy ? "Saving…" : "Save album"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AlbumNameDialog;
