"use client";

import { ImageUpscale, Scissors, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type AiEdit, type AiSource, planAiEdit } from "@/lib/transforms/ai";

const EDITS: { name: string; Icon: typeof Sparkles; edit: AiEdit }[] = [
  { name: "Restore", Icon: Sparkles, edit: { op: "restore", params: {} } },
  { name: "Upscale", Icon: ImageUpscale, edit: { op: "upscale", params: {} } },
  { name: "Remove background", Icon: Scissors, edit: { op: "background-remove", params: {} } },
];

type Props = {
  source: AiSource;
  // The AI edit that's running now.
  running: AiEdit["op"] | null;
  disabled: boolean;
  onRun: (edit: AiEdit) => void;
};

// The AI edits with nothing to set: a click runs them.
const AiButtons = ({ source, running, disabled, onRun }: Props) => {
  const edits = EDITS.map((one) => {
    const plan = planAiEdit(one.edit, source);
    return { ...one, problem: "message" in plan ? plan.message : null };
  });
  // Edits with the same problem say it once.
  const problems = [...new Set(edits.flatMap(({ problem }) => problem ?? []))];

  return (
    <section aria-label="AI edits" className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {edits.map(({ name, Icon, edit, problem }) => (
          <Button
            key={edit.op}
            variant="outline"
            disabled={disabled || problem !== null}
            onClick={() => onRun(edit)}
          >
            <Icon aria-hidden />
            {running === edit.op ? "Working…" : name}
          </Button>
        ))}
      </div>
      {running ? (
        <p role="status" className="text-sm text-muted-foreground">
          The AI is working on it. This can take a minute or two; the result is saved as a new
          version.
        </p>
      ) : (
        problems.map((problem) => (
          <p key={problem} className="text-sm text-muted-foreground">
            {problem}
          </p>
        ))
      )}
    </section>
  );
};

export default AiButtons;
