"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { setTagsAction } from "@/app/library/organise-actions";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { parseTags, type TagsValues, tagsSchema } from "@/lib/validation/organise";

const TagsForm = ({ id, tags }: { id: string; tags: string[] }) => {
  const form = useForm<TagsValues>({
    resolver: zodResolver(tagsSchema),
    defaultValues: { id, tags: tags.join(", ") },
  });
  const busy = form.formState.isSubmitting;

  const onSubmit = async (values: TagsValues) => {
    try {
      const result = await setTagsAction(values);
      // Show them as they were saved: lowercase, each one once.
      if (result.ok) form.reset({ id, tags: parseTags(values.tags).join(", ") });
      else form.setError("tags", { message: result.message });
    } catch {
      form.setError("tags", { message: "The tags weren't saved. Try again." });
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        name="tags"
        control={form.control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="image-tags">Tags</FieldLabel>
            <div className="flex gap-2">
              <Input
                {...field}
                id="image-tags"
                autoComplete="off"
                autoCapitalize="none"
                disabled={busy}
                aria-invalid={fieldState.invalid}
              />
              <Button type="submit" variant="outline" disabled={busy || !form.formState.isDirty}>
                {busy ? "Saving…" : "Save tags"}
              </Button>
            </div>
            <FieldDescription>Separate tags with commas, like: beach, sunset</FieldDescription>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />
    </form>
  );
};

export default TagsForm;
