"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import PasswordInput from "@/components/password-input";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { creditsText } from "@/lib/credits-text";
import { type DeleteAccountValues, deleteAccountSchema } from "@/lib/validation/profile";

const DeleteAccount = ({ credits }: { credits: number }) => {
  const [open, setOpen] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const form = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { password: "" },
  });
  const busy = form.formState.isSubmitting || redirecting;

  const onSubmit = async ({ password }: DeleteAccountValues) => {
    const { error } = await authClient.deleteUser({ password });
    if (error) {
      form.setError("password", { message: authErrorMessage(error) });
      return;
    }
    // The account and its sessions are gone: start clean on the home page.
    setRedirecting(true);
    window.location.assign("/");
  };

  const onOpenChange = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (!next) form.reset();
  };

  return (
    <Card className="border-destructive/50">
      <CardHeader>
        <CardTitle>Delete account</CardTitle>
        <CardDescription>
          Deletes your account and all your images, and signs you out everywhere. This can't be
          undone.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog open={open} onOpenChange={onOpenChange}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Delete account</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                <AlertDialogDescription>
                  Your account, images and albums are deleted for good.
                  {credits > 0 && ` You also lose your ${creditsText(credits)}.`} Enter your
                  password to confirm.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <FieldGroup className="my-4">
                <Controller
                  name="password"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="delete-password">Password</FieldLabel>
                      <PasswordInput
                        {...field}
                        id="delete-password"
                        autoComplete="current-password"
                        disabled={busy}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
              </FieldGroup>
              <AlertDialogFooter>
                <AlertDialogCancel type="button" disabled={busy}>
                  Cancel
                </AlertDialogCancel>
                {/* A plain submit button, not AlertDialogAction: that one closes
                    the dialog on click, before we know if the password was right. */}
                <Button type="submit" variant="destructive" disabled={busy}>
                  {busy ? "Deleting…" : "Delete account"}
                </Button>
              </AlertDialogFooter>
            </form>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
};

export default DeleteAccount;
