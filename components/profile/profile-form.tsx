"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { type ProfileValues, profileSchema } from "@/lib/validation/profile";

type Props = { name: string; username: string };

const ProfileForm = ({ name, username }: Props) => {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name, username },
  });

  const onSubmit = async (values: ProfileValues) => {
    setSaved(false);
    const { error } = await authClient.updateUser(values);
    if (error) {
      const message = authErrorMessage(error);
      if (error.code?.startsWith("USERNAME") || error.code === "INVALID_USERNAME") {
        form.setError("username", { message });
      } else {
        form.setError("root", { message });
      }
      return;
    }
    // Show what was stored (the username is saved in lowercase) and let the
    // server components (the header's name) read the change.
    form.reset({ ...values, username: values.username.toLowerCase() });
    setSaved(true);
    router.refresh();
  };

  const busy = form.formState.isSubmitting;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>Your name and the username for your public page.</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="profile-name">Name</FieldLabel>
                  <Input
                    {...field}
                    id="profile-name"
                    autoComplete="name"
                    disabled={busy}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="username"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="profile-username">Username</FieldLabel>
                  <Input
                    {...field}
                    id="profile-username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={busy}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    3–30 letters, numbers, _ or . Saved in lowercase.
                  </FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            {form.formState.errors.root && <FieldError errors={[form.formState.errors.root]} />}
            <Field orientation="horizontal">
              <Button type="submit" disabled={busy || !form.formState.isDirty}>
                {busy ? "Saving…" : "Save"}
              </Button>
              {saved && !form.formState.isDirty && (
                <FieldDescription role="status">Saved.</FieldDescription>
              )}
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
};

export default ProfileForm;
