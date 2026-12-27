import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export type ToolProps = {
  title: string;
  version: { n: number; width: number; height: number; previewUrl: string };
  busy: boolean;
  onCancel: () => void;
};

type Props = {
  label: string;
  save: string;
  // On the button while it works.
  saving?: string;
  busy: boolean;
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
  children: ReactNode;
};

// The settings of one edit, with its Save and Cancel buttons.
const Panel = ({
  label,
  save,
  saving = "Saving…",
  busy,
  canSave,
  onSave,
  onCancel,
  children,
}: Props) => {
  return (
    <form
      aria-label={label}
      noValidate
      className="flex flex-col gap-4 rounded-lg border p-4 lg:col-start-2 lg:row-start-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave && !busy) onSave();
      }}
    >
      {children}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !canSave}>
          {busy ? saving : save}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

export default Panel;
