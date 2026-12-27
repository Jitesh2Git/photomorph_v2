"use client";

import { type ChangeEvent, useRef, useState } from "react";
import {
  completeAvatarUpload,
  removeAvatarAction,
  requestAvatarUpload,
} from "@/app/profile/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import UserAvatar from "@/components/user-avatar";
import { postFile, UploadRefusedError } from "@/lib/post-file";
import { uploadRequestSchema } from "@/lib/validation/upload";

type Props = { name: string; avatarUrl: string | null };

// Throws nothing: returns what went wrong, or null.
const upload = async (file: File) => {
  const details = { fileName: file.name, size: file.size, type: file.type };
  const checked = uploadRequestSchema.safeParse(details);
  if (!checked.success) return checked.error.issues[0]?.message ?? "Invalid file";
  try {
    const form = await requestAvatarUpload(details);
    if (!form.ok) return form.message;
    await postFile(form, file, () => {});
    const result = await completeAvatarUpload({ publicId: form.fields.public_id });
    return result.ok ? null : result.message;
  } catch (error) {
    return error instanceof UploadRefusedError
      ? "This file can't be used. Try a JPG, PNG, WebP or HEIC image."
      : "The upload didn't finish. Check your connection and try again.";
  }
};

const AvatarForm = ({ name, avatarUrl }: Props) => {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const onChoose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // So the same file can be chosen again.
    if (!file) return;
    setBusy("upload");
    setMessage(null);
    setMessage(await upload(file));
    setBusy(null);
  };

  const onRemove = async () => {
    setBusy("remove");
    setMessage(null);
    const result = await removeAvatarAction().catch(() => null);
    if (!result?.ok) setMessage(result?.message ?? "The picture wasn't removed. Try again.");
    setBusy(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Picture</CardTitle>
        <CardDescription>JPG, PNG, WebP or HEIC, up to 10 MB.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar name={name} url={avatarUrl} className="size-20" />
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            onChange={onChoose}
            aria-label="Picture file"
            className="hidden"
          />
          <Button variant="outline" disabled={busy !== null} onClick={() => input.current?.click()}>
            {busy === "upload" ? "Uploading…" : avatarUrl ? "Change picture" : "Upload picture"}
          </Button>
          {avatarUrl && (
            <Button variant="ghost" disabled={busy !== null} onClick={onRemove}>
              {busy === "remove" ? "Removing…" : "Remove"}
            </Button>
          )}
        </div>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default AvatarForm;
