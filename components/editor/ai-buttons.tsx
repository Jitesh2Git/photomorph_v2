"use client";

import {
  Eraser,
  ImageUpscale,
  Mountain,
  PaintBucket,
  Replace,
  Scissors,
  Sparkles,
  UnfoldHorizontal,
} from "lucide-react";
import { type AiToolOp, isAiTool } from "@/components/editor/ai-tool";
import { Button } from "@/components/ui/button";
import { creditsText } from "@/lib/credits-text";
import { type AiEdit, type AiOp, type AiSource, aiProblem, priceOf } from "@/lib/transforms/ai";

const EDITS: { op: AiOp; name: string; Icon: typeof Sparkles }[] = [
  { op: "restore", name: "Restore", Icon: Sparkles },
  { op: "upscale", name: "Upscale", Icon: ImageUpscale },
  { op: "background-remove", name: "Remove background", Icon: Scissors },
  { op: "background-replace", name: "Replace background", Icon: Mountain },
  { op: "fill", name: "Fill", Icon: UnfoldHorizontal },
  { op: "remove", name: "Remove object", Icon: Eraser },
  { op: "object-replace", name: "Replace object", Icon: Replace },
  { op: "recolor", name: "Recolour", Icon: PaintBucket },
];

type Props = {
  source: AiSource;
  // The user's balance.
  credits: number;
  // The AI edit that's running now.
  running: AiOp | null;
  // Any open panel.
  open: string | null;
  busy: boolean;
  onOpen: (tool: AiToolOp | null) => void;
  onRun: (edit: AiEdit) => void;
};

const AiButtons = ({ source, credits, running, open, busy, onOpen, onRun }: Props) => {
  const edits = EDITS.map((one) => ({
    ...one,
    price: priceOf(one.op),
    problem:
      aiProblem(one.op, source)?.message ??
      (priceOf(one.op) > credits
        ? "You don't have enough credits for the edits that are switched off."
        : null),
  }));
  // Edits with the same problem say it once.
  const problems = [...new Set(edits.flatMap(({ problem }) => problem ?? []))];

  return (
    <section aria-label="AI edits" className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        You have {creditsText(credits)}. The number on a button is what the edit costs, if it works.
      </p>
      <div className="flex flex-wrap gap-2">
        {edits.map(({ op, name, Icon, price, problem }) => {
          const content = (
            <>
              <Icon aria-hidden />
              {running === op ? "Working…" : name}
              <span aria-hidden className="tabular-nums opacity-70">
                {price}
              </span>
              <span className="sr-only">{creditsText(price)}</span>
            </>
          );
          return isAiTool(op) ? (
            <Button
              key={op}
              variant={open === op ? "default" : "outline"}
              aria-pressed={open === op}
              disabled={busy || problem !== null}
              onClick={() => onOpen(open === op ? null : op)}
            >
              {content}
            </Button>
          ) : (
            // Nothing to set: a click runs it, unless a panel has changes to lose.
            <Button
              key={op}
              variant="outline"
              disabled={busy || open !== null || problem !== null}
              onClick={() => onRun({ op, params: {} })}
            >
              {content}
            </Button>
          );
        })}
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
