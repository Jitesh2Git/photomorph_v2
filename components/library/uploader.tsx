"use client";

import { Upload as UploadIcon } from "lucide-react";
import { type DragEvent, useEffect, useRef, useState } from "react";
import UploadList from "@/components/library/upload-list";
import { useUploads } from "@/components/library/use-uploads";
import { Button } from "@/components/ui/button";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

const hasFiles = (event: { dataTransfer: DataTransfer | null }) =>
  event.dataTransfer?.types.includes("Files") ?? false;

// Three ways in (drop, picker, paste), one queue.
const Uploader = () => {
  const { uploads, busy, addFiles, retry, clearFinished } = useUploads();
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = event.clipboardData?.files;
      if (!files?.length) return;
      event.preventDefault();
      addFiles(files);
    };
    // A file dropped beside the box would otherwise open in the tab, replacing the app.
    const ignoreDrop = (event: globalThis.DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    document.addEventListener("paste", onPaste);
    window.addEventListener("dragover", ignoreDrop);
    window.addEventListener("drop", ignoreDrop);
    return () => {
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", ignoreDrop);
      window.removeEventListener("drop", ignoreDrop);
    };
  }, [addFiles]);

  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    // Moving onto something inside the box isn't leaving it.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Upload images"
        onDragEnter={(event) => setDragging(hasFiles(event))}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-10 text-center ${dragging ? "border-primary bg-muted" : ""}`}
      >
        <UploadIcon className="size-8 text-muted-foreground" aria-hidden />
        <p className="font-medium">Drop images here, or paste them</p>
        <Button onClick={() => input.current?.click()}>Choose images</Button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          aria-label="Choose images"
          className="hidden"
          onChange={(event) => {
            addFiles(event.target.files ?? []);
            event.target.value = ""; // So the same file can be chosen again.
          }}
        />
        <p className="text-sm text-muted-foreground">JPG, PNG, WebP or HEIC, up to 10 MB each</p>
      </section>
      {uploads.length > 0 && (
        <UploadList uploads={uploads} busy={busy} onRetry={retry} onClear={clearFinished} />
      )}
    </div>
  );
};

export default Uploader;
