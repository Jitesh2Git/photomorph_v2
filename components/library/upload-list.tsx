"use client";

import type { Upload } from "@/components/library/use-uploads";
import { Button } from "@/components/ui/button";

type Props = {
  uploads: Upload[];
  busy: boolean;
  onRetry: (id: string) => void;
  onClear: () => void;
};

const statusText = (upload: Upload) => {
  switch (upload.status) {
    case "waiting":
      return "Waiting";
    case "uploading":
      return `${upload.progress}%`;
    case "checking":
      return "Checking…";
    case "done":
      return "Uploaded";
    case "failed":
      return "Failed";
  }
};

const UploadList = ({ uploads, busy, onRetry, onClear }: Props) => {
  const done = uploads.filter((upload) => upload.status === "done").length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <p role="status" className="text-sm text-muted-foreground">
          {done} of {uploads.length} uploaded
        </p>
        {!busy && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear list
          </Button>
        )}
      </div>
      <ul aria-label="Uploads" className="divide-y rounded-xl border">
        {uploads.map((upload) => (
          <li key={upload.id} className="flex flex-col gap-1.5 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="truncate">{upload.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-muted-foreground tabular-nums">
                {statusText(upload)}
                {upload.status === "failed" && upload.canRetry && (
                  <Button variant="outline" size="xs" onClick={() => onRetry(upload.id)}>
                    Try again
                  </Button>
                )}
              </span>
            </div>
            {(upload.status === "uploading" || upload.status === "checking") && (
              <progress
                value={upload.progress}
                max={100}
                aria-label={`Uploading ${upload.name}`}
                className="h-1.5 w-full accent-primary"
              />
            )}
            {upload.message && <p className="text-destructive">{upload.message}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default UploadList;
