"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { importImage } from "@/app/library/actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type ImportUrlValues, importUrlSchema } from "@/lib/validation/upload";

const ImportForm = () => {
  const [imported, setImported] = useState(false);
  const form = useForm<ImportUrlValues>({
    resolver: zodResolver(importUrlSchema),
    defaultValues: { url: "" },
  });
  const busy = form.formState.isSubmitting;

  const onSubmit = async (values: ImportUrlValues) => {
    setImported(false);
    try {
      const result = await importImage(values);
      if (!result.ok) {
        form.setError("url", { message: result.message });
        return;
      }
      form.reset();
      setImported(true);
    } catch {
      form.setError("url", { message: "The import didn't finish. Try again." });
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        name="url"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="import-url">Import from a web address</FieldLabel>
            <div className="flex gap-2">
              <Input
                {...field}
                id="import-url"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://example.com/photo.jpg"
                disabled={busy}
                aria-invalid={fieldState.invalid}
              />
              <Button type="submit" variant="outline" disabled={busy}>
                {busy ? "Importing…" : "Import"}
              </Button>
            </div>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            {imported && !form.formState.isDirty && !fieldState.invalid && (
              <FieldDescription role="status">Image imported.</FieldDescription>
            )}
          </Field>
        )}
      />
    </form>
  );
};

export default ImportForm;
