"use client";

import { type PointerEvent, useRef, useState } from "react";
import Panel, { type ToolProps } from "@/components/editor/panel";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { BasicEdit } from "@/lib/transforms/basic";
import {
  type Box,
  type Corner,
  largestBox,
  moveBox,
  resizeBox,
  startBox,
} from "@/lib/transforms/crop-box";

const SHAPES = [
  { name: "Free", ratio: null },
  { name: "1:1", ratio: 1 },
  { name: "4:3", ratio: 4 / 3 },
  { name: "3:2", ratio: 3 / 2 },
  { name: "16:9", ratio: 16 / 9 },
  { name: "9:16", ratio: 9 / 16 },
];

const CORNERS: Record<Corner, string> = {
  nw: "top-0 left-0 cursor-nwse-resize",
  ne: "top-0 right-0 cursor-nesw-resize",
  sw: "bottom-0 left-0 cursor-nesw-resize",
  se: "right-0 bottom-0 cursor-nwse-resize",
};

type NumberFieldProps = { id: string; label: string; value: number; onCommit: (n: number) => void };

// Takes the typed number when the user leaves the field or presses Enter, not after every
// digit: "120" would pass through 1 and 12.
const NumberField = ({ id, label, value, onCommit }: NumberFieldProps) => {
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    const number = Number(typed);
    if (typed?.trim() && Number.isFinite(number)) onCommit(number);
    setTyped(null);
  };
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        value={typed ?? value}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          // Shows the box first; Enter doesn't save.
          event.preventDefault();
          commit();
        }}
      />
    </Field>
  );
};

type Props = ToolProps & { onSave: (edit: BasicEdit) => void };

const CropTool = ({ title, version, busy, onSave, onCancel }: Props) => {
  const [box, setBox] = useState(() => startBox(version));
  const [ratio, setRatio] = useState<number | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ corner: Corner | null; x: number; y: number; box: Box } | null>(null);
  const isWhole = box.width === version.width && box.height === version.height;

  const startDrag = (corner: Corner | null) => (event: PointerEvent) => {
    if (busy || event.button !== 0) return;
    // A corner lies on the box: without this, the box would move as well.
    event.stopPropagation();
    // Keeps following the pointer outside the picture.
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { corner, x: event.clientX, y: event.clientY, box };
  };

  const onDrag = (event: PointerEvent) => {
    if (!drag.current || !area.current) return;
    event.stopPropagation();
    const { corner, x, y, box: from } = drag.current;
    // From pixels on the screen to pixels of the image.
    const scale = version.width / area.current.clientWidth;
    const dx = (event.clientX - x) * scale;
    const dy = (event.clientY - y) * scale;
    setBox(
      corner ? resizeBox(from, corner, dx, dy, version, ratio) : moveBox(from, dx, dy, version),
    );
  };

  const endDrag = () => {
    drag.current = null;
  };

  const dragging = (corner: Corner | null) => ({
    onPointerDown: startDrag(corner),
    onPointerMove: onDrag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  });

  // Typing a side works like dragging the bottom right corner.
  const typeSize = (width: number, height: number) =>
    setBox(resizeBox(box, "se", width - box.width, height - box.height, version, ratio));

  const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

  return (
    <>
      <Panel
        label="Crop"
        save="Save crop"
        busy={busy}
        canSave={!isWhole}
        onSave={() => onSave({ op: "crop", params: box })}
        onCancel={onCancel}
      >
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Shape</legend>
          {SHAPES.map((shape) => (
            <Button
              key={shape.name}
              type="button"
              size="sm"
              variant={shape.ratio === ratio ? "default" : "outline"}
              aria-pressed={shape.ratio === ratio}
              onClick={() => {
                setRatio(shape.ratio);
                if (shape.ratio) setBox(largestBox(version, shape.ratio));
              }}
            >
              {shape.name}
            </Button>
          ))}
        </fieldset>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
          <NumberField
            id="crop-width"
            label="Width"
            value={box.width}
            onCommit={(width) => typeSize(width, ratio ? width / ratio : box.height)}
          />
          <NumberField
            id="crop-height"
            label="Height"
            value={box.height}
            onCommit={(height) => typeSize(ratio ? height * ratio : box.width, height)}
          />
          <NumberField
            id="crop-left"
            label="From the left"
            value={box.x}
            onCommit={(x) => setBox(moveBox(box, x - box.x, 0, version))}
          />
          <NumberField
            id="crop-top"
            label="From the top"
            value={box.y}
            onCommit={(y) => setBox(moveBox(box, 0, y - box.y, version))}
          />
        </div>
      </Panel>
      <PictureFrame size={version}>
        <VersionPicture src={version.previewUrl} alt={title} />
        <div ref={area} className="absolute inset-0">
          {/* The shadow darkens everything around the box. For the keyboard, there are the fields. */}
          <div
            data-testid="crop-box"
            {...dragging(null)}
            className="absolute cursor-move touch-none border border-background ring-1 ring-foreground"
            style={{
              left: percent(box.x, version.width),
              top: percent(box.y, version.height),
              width: percent(box.width, version.width),
              height: percent(box.height, version.height),
              boxShadow:
                "0 0 0 200vmax color-mix(in oklab, var(--background) 65%, transparent), 0 0 0 1px var(--foreground)",
            }}
          >
            {(Object.keys(CORNERS) as Corner[]).map((corner) => (
              <div
                key={corner}
                data-testid={`crop-${corner}`}
                {...dragging(corner)}
                className={`absolute size-5 touch-none border border-foreground bg-background ${CORNERS[corner]}`}
              />
            ))}
          </div>
        </div>
      </PictureFrame>
    </>
  );
};

export default CropTool;
