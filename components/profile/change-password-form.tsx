"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import PasswordInput from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { type ChangePasswordValues, changePasswordSchema } from "@/lib/validation/profile";

const emptyValues: ChangePasswordValues = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
  revokeOtherSessions: true,
};

const ChangePasswordForm = () => {
  const [changed, setChanged] = useState(false);
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: emptyValues,
  });

  const onSubmit = async ({
    currentPassword,
    newPassword,
    revokeOtherSessions,
  }: ChangePasswordValues) => {
    setChanged(false);
    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions,
    });
    if (error) {
      if (error.code === "INVALID_PASSWORD") {
        form.setError("currentPassword", { message: authErrorMessage(error) });
      } else {
        form.setError("root", { message: authErrorMessage(error) });
      }
      return;
    }
    // Never keep passwords in the form after a change.
    form.reset(emptyValues);
    setChanged(true);
  };

  const busy = form.formState.isSubmitting;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>You need your current password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>
            <Controller
              name="currentPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="current-password">Current password</FieldLabel>
                  <PasswordInput
                    {...field}
                    id="current-password"
                    autoComplete="current-password"
                    disabled={busy}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="newPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="new-password">New password</FieldLabel>
                  <PasswordInput
                    {...field}
                    id="new-password"
                    autoComplete="new-password"
                    disabled={busy}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>At least 8 characters.</FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="confirmPassword"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="confirm-password">Confirm new password</FieldLabel>
                  <PasswordInput
                    {...field}
                    id="confirm-password"
                    autoComplete="new-password"
                    disabled={busy}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="revokeOtherSessions"
              control={form.control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Checkbox
                    id="revoke-other-sessions"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    disabled={busy}
                  />
                  <FieldLabel htmlFor="revoke-other-sessions" className="font-normal">
                    Sign out my other devices
                  </FieldLabel>
                </Field>
              )}
            />
            {form.formState.errors.root && <FieldError errors={[form.formState.errors.root]} />}
            <Field orientation="horizontal">
              <Button type="submit" disabled={busy}>
                {busy ? "Changing…" : "Change password"}
              </Button>
              {changed && <FieldDescription role="status">Password changed.</FieldDescription>}
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
};

export default ChangePasswordForm;
