"use client";

import { useState } from "react";
import Panel, { type ToolProps } from "@/components/editor/panel";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type BasicEdit, basicEditSchema, buildBasicEdit, type Size } from "@/lib/transforms/basic";

type Side = "width" | "height";

// The same checks as the server, so the other side and any problem show while typing.
const check = (side: Side, typed: string, size: Size) => {
  const edit = basicEditSchema.safeParse({ op: "resize", params: { side, length: Number(typed) } });
  if (!edit.success) return { message: "Type a whole number of pixels." };
  const built = buildBasicEdit(edit.data, size);
  return "message" in built ? built : { ...built, edit: edit.data };
};

type Props = ToolProps & { onSave: (edit: BasicEdit) => void };

const ResizeTool = ({ title, version, busy, onSave, onCancel }: Props) => {
  // The side typed last; the other one follows. Null until something is typed.
  const [typed, setTyped] = useState<{ side: Side; text: string } | null>(null);
  const result = typed && check(typed.side, typed.text, version);
  const ready = result && "edit" in result ? result : null;

  const shown = (side: Side) => {
    if (!typed) return version[side];
    if (typed.side === side) return typed.text;
    return ready ? ready[side] : "";
  };

  const problem = result && "message" in result ? result.message : null;

  return (
    <>
      <Panel
        label="Resize"
        save="Save size"
        busy={busy}
        canSave={ready !== null}
        onSave={() => ready && onSave(ready.edit)}
        onCancel={onCancel}
      >
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          {(["width", "height"] as const).map((side) => (
            <Field key={side} data-invalid={problem !== null && typed?.side === side}>
              <FieldLabel htmlFor={`resize-${side}`}>
                {side === "width" ? "Width" : "Height"}
              </FieldLabel>
              <Input
                id={`resize-${side}`}
                type="number"
                inputMode="numeric"
                min={1}
                value={shown(side)}
                onChange={(event) => setTyped({ side, text: event.target.value })}
                aria-invalid={problem !== null && typed?.side === side}
              />
            </Field>
          ))}
        </div>
        {problem ? (
          <FieldError>{problem}</FieldError>
        ) : (
          <FieldDescription>
            In pixels. The other side follows, so nothing gets stretched.
          </FieldDescription>
        )}
      </Panel>
      <PictureFrame size={version}>
        <VersionPicture src={version.previewUrl} alt={title} />
      </PictureFrame>
    </>
  );
};

export default ResizeTool;
