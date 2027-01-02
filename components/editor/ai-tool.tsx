"use client";

import { useState } from "react";
import Panel, { type ToolProps } from "@/components/editor/panel";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { creditsText } from "@/lib/credits-text";
import {
  type AiEdit,
  type AiOp,
  type AiSource,
  aiEditSchema,
  FILL_SHAPES,
  type FillShape,
  fillSize,
  MAX_PROMPT_LENGTH,
  planAiEdit,
  priceOf,
} from "@/lib/transforms/ai";

type TextField = { name: "prompt" | "from" | "to"; label: string; example: string };
type Tool = { label: string; run: string; fields: TextField[]; hint: string };

const UNCHANGED =
  "If the picture looks the same afterwards, the AI didn't find it: try another word.";

// The AI edits with something to set. All of them use the panel below.
const AI_TOOLS = {
  fill: {
    label: "Fill",
    run: "Fill the picture",
    fields: [{ name: "prompt", label: "What to add (optional)", example: "a sandy beach" }],
    hint: "Choose a new shape. The AI invents what's in the grey parts.",
  },
  remove: {
    label: "Remove object",
    run: "Remove it",
    fields: [{ name: "prompt", label: "What to remove", example: "the red car" }],
    hint: `Not for faces or hands. ${UNCHANGED}`,
  },
  recolor: {
    label: "Recolour",
    run: "Recolour it",
    fields: [{ name: "prompt", label: "What to recolour", example: "jacket" }],
    hint: UNCHANGED,
  },
  "object-replace": {
    label: "Replace object",
    run: "Replace it",
    fields: [
      { name: "from", label: "What to replace", example: "bicycle" },
      { name: "to", label: "With what", example: "a blue scooter" },
    ],
    hint: "Not for faces, hands or text.",
  },
  "background-replace": {
    label: "Replace background",
    run: "Replace the background",
    fields: [{ name: "prompt", label: "New background (optional)", example: "a snowy mountain" }],
    hint: "Without words, the AI chooses a background that suits the picture.",
  },
} satisfies Partial<Record<AiOp, Tool>>;

export type AiToolOp = keyof typeof AI_TOOLS;
export const isAiTool = (op: string): op is AiToolOp => op in AI_TOOLS;

type Props = Omit<ToolProps, "version"> & {
  version: ToolProps["version"] & AiSource;
  op: AiToolOp;
  onRun: (edit: AiEdit) => void;
};

const AiTool = ({ title, version, busy, op, onRun, onCancel }: Props) => {
  const tool: Tool = AI_TOOLS[op];
  const [texts, setTexts] = useState({ prompt: "", from: "", to: "" });
  const [shape, setShape] = useState<FillShape | null>(null);
  const [color, setColor] = useState("#3366cc");
  const [all, setAll] = useState(false);
  // Problems show once the user has tried to run it, not while typing the first word.
  const [tried, setTried] = useState(false);

  // The same checks as the server. It picks the params this edit has, and drops the rest.
  const parsed = aiEditSchema.safeParse({
    op,
    params: { ...texts, shape, color: color.slice(1), all },
  });
  const plan = parsed.success ? planAiEdit(parsed.data, version) : null;
  const planProblem = plan && "message" in plan ? plan.message : null;
  const problemOf = (name: string) =>
    tried ? parsed.error?.issues.find(({ path }) => path[1] === name)?.message : undefined;

  const run = () => {
    setTried(true);
    if (parsed.success && !planProblem) onRun(parsed.data);
  };

  const canRepeat = op === "remove" || op === "recolor";

  return (
    <>
      <Panel
        label={tool.label}
        save={`${tool.run} (${creditsText(priceOf(op))})`}
        saving="Working…"
        busy={busy}
        canSave={op !== "fill" || shape !== null}
        onSave={run}
        onCancel={onCancel}
      >
        {op === "fill" && (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Shape</legend>
            {(Object.keys(FILL_SHAPES) as FillShape[]).map((name) => (
              <Button
                key={name}
                type="button"
                size="sm"
                variant={name === shape ? "default" : "outline"}
                aria-pressed={name === shape}
                disabled={busy}
                onClick={() => setShape(name)}
              >
                {name}
              </Button>
            ))}
          </fieldset>
        )}
        {tool.fields.map(({ name, label, example }) => {
          const problem = problemOf(name);
          return (
            <Field key={name} data-invalid={problem !== undefined}>
              <FieldLabel htmlFor={`ai-${name}`}>{label}</FieldLabel>
              <Input
                id={`ai-${name}`}
                autoComplete="off"
                maxLength={MAX_PROMPT_LENGTH}
                placeholder={example}
                disabled={busy}
                value={texts[name]}
                onChange={(event) => setTexts({ ...texts, [name]: event.target.value })}
                aria-invalid={problem !== undefined}
              />
              {problem && <FieldError>{problem}</FieldError>}
            </Field>
          );
        })}
        {op === "recolor" && (
          <Field orientation="horizontal">
            <FieldLabel htmlFor="ai-color">New colour</FieldLabel>
            <input
              id="ai-color"
              type="color"
              value={color}
              disabled={busy}
              onChange={(event) => setColor(event.target.value)}
              className="h-8 w-14 rounded-lg border border-input bg-transparent p-1"
            />
          </Field>
        )}
        {canRepeat && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="ai-all"
              checked={all}
              disabled={busy}
              onCheckedChange={(checked) => setAll(checked === true)}
            />
            <FieldLabel htmlFor="ai-all">Every one in the picture</FieldLabel>
          </div>
        )}
        {planProblem ? (
          <FieldError>{planProblem}</FieldError>
        ) : (
          <FieldDescription>{tool.hint}</FieldDescription>
        )}
      </Panel>
      {/* For fill, the frame has the new shape: what's empty is what the AI adds. */}
      <PictureFrame size={op === "fill" && shape ? fillSize(version, shape) : version}>
        <VersionPicture src={version.previewUrl} alt={title} />
      </PictureFrame>
    </>
  );
};

export default AiTool;
