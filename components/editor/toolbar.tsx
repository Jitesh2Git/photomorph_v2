"use client";

import {
  CaretsToAxisDashedHorizontal,
  CaretsToAxisDashedVertical,
  Crop,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scaling,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BasicEdit } from "@/lib/transforms/basic";

export type BasicTool = "crop" | "resize" | "filters";

const TOOLS = [
  { tool: "crop", name: "Crop", Icon: Crop },
  { tool: "resize", name: "Resize", Icon: Scaling },
  { tool: "filters", name: "Filters", Icon: SlidersHorizontal },
] as const;

// These have nothing to set, so a click saves them.
const AT_ONCE: { name: string; Icon: typeof Crop; edit: BasicEdit }[] = [
  { name: "Rotate left", Icon: RotateCcw, edit: { op: "rotate", params: { angle: 270 } } },
  { name: "Rotate right", Icon: RotateCw, edit: { op: "rotate", params: { angle: 90 } } },
  { name: "Rotate 180°", Icon: RefreshCw, edit: { op: "rotate", params: { angle: 180 } } },
  {
    name: "Flip horizontally",
    Icon: CaretsToAxisDashedVertical,
    edit: { op: "flip", params: { direction: "horizontal" } },
  },
  {
    name: "Flip vertically",
    Icon: CaretsToAxisDashedHorizontal,
    edit: { op: "flip", params: { direction: "vertical" } },
  },
];

type Props = {
  // Any open panel, an AI edit's too.
  open: string | null;
  busy: boolean;
  onOpen: (tool: BasicTool | null) => void;
  onSave: (edit: BasicEdit) => void;
};

const Toolbar = ({ open, busy, onOpen, onSave }: Props) => {
  return (
    <section aria-label="Edits" className="flex flex-wrap gap-2">
      {TOOLS.map(({ tool, name, Icon }) => (
        <Button
          key={tool}
          variant={open === tool ? "default" : "outline"}
          aria-pressed={open === tool}
          disabled={busy}
          onClick={() => onOpen(open === tool ? null : tool)}
        >
          <Icon aria-hidden />
          {name}
        </Button>
      ))}
      {AT_ONCE.map(({ name, Icon, edit }) => (
        <Button
          key={name}
          variant="outline"
          size="icon"
          aria-label={name}
          title={name}
          // An open panel has changes that this would throw away.
          disabled={busy || open !== null}
          onClick={() => onSave(edit)}
        >
          <Icon aria-hidden />
        </Button>
      ))}
    </section>
  );
};

export default Toolbar;
