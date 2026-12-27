"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { renameImageAction } from "@/app/library/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type RenameImageValues, renameImageSchema } from "@/lib/validation/library";

const RenameForm = ({ id, title }: { id: string; title: string }) => {
  const form = useForm<RenameImageValues>({
    resolver: zodResolver(renameImageSchema),
    defaultValues: { id, title },
  });
  const busy = form.formState.isSubmitting;

  const onSubmit = async (values: RenameImageValues) => {
    try {
      const result = await renameImageAction(values);
      if (result.ok) form.reset(values);
      else form.setError("title", { message: result.message });
    } catch {
      form.setError("title", { message: "The title wasn't saved. Try again." });
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        name="title"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="image-title">Title</FieldLabel>
            <div className="flex gap-2">
              <Input
                {...field}
                id="image-title"
                autoComplete="off"
                disabled={busy}
                aria-invalid={fieldState.invalid}
              />
              <Button type="submit" variant="outline" disabled={busy || !form.formState.isDirty}>
                {busy ? "Saving…" : "Save title"}
              </Button>
            </div>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
    </form>
  );
};

export default RenameForm;
