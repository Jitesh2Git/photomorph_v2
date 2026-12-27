"use client";

import { useState } from "react";
import { deleteImagesAction, getOriginalsAction } from "@/app/library/actions";
import ConfirmDelete from "@/components/library/confirm-delete";
import { Button } from "@/components/ui/button";
import { MAX_ZIP } from "@/lib/image-limits";
import { makeZip } from "@/lib/zip";

type Props = {
  ids: string[];
  onSelectAll: () => void;
  onDone: () => void;
};

const save = (blob: Blob) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "photomorph.zip";
  link.click();
  // Later, because the browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};

// Shown in select mode, for the images ticked on this page.
const SelectionBar = ({ ids, onSelectAll, onDone }: Props) => {
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const count = ids.length;
  const images = count === 1 ? "image" : "images";

  const onDownload = async () => {
    setMessage("");
    setProgress("Preparing…");
    try {
      const result = await getOriginalsAction(ids);
      if (result.ok) {
        const total = result.files.length;
        save(
          await makeZip(result.files, (done) => setProgress(`Downloading ${done} of ${total}…`)),
        );
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("The ZIP couldn't be made. Try again.");
    }
    setProgress(null);
  };

  const onDelete = async () => {
    const result = await deleteImagesAction(ids);
    if (result.ok) onDone();
    return result;
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="mr-2">
          {count} selected
        </p>
        <Button variant="outline" size="sm" onClick={onSelectAll}>
          Select all on this page
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={count === 0 || count > MAX_ZIP || progress !== null}
          onClick={onDownload}
        >
          {progress ?? "Download ZIP"}
        </Button>
        <ConfirmDelete
          label="Delete selected"
          size="sm"
          disabled={count === 0 || progress !== null}
          heading={`Delete ${count} ${images}?`}
          description="They are deleted for good, with all their versions."
          failure="The images couldn't be deleted. Try again."
          onDelete={onDelete}
        />
        <Button variant="ghost" size="sm" disabled={progress !== null} onClick={onDone}>
          Done
        </Button>
      </div>
      {count > MAX_ZIP && (
        <p className="text-sm text-muted-foreground">A ZIP can hold up to {MAX_ZIP} images.</p>
      )}
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  );
};

export default SelectionBar;
