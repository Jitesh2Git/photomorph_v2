"use client";

import { Download } from "lucide-react";
import { useState, useTransition } from "react";
import { runAiEditAction, saveBasicEditAction } from "@/app/library/[id]/actions";
import AiButtons from "@/components/editor/ai-buttons";
import AiTool, { type AiToolOp, isAiTool } from "@/components/editor/ai-tool";
import CompareSlider from "@/components/editor/compare-slider";
import CropTool from "@/components/editor/crop-tool";
import ExportTool from "@/components/editor/export-tool";
import FiltersTool from "@/components/editor/filters-tool";
import ResizeTool from "@/components/editor/resize-tool";
import Timeline from "@/components/editor/timeline";
import Toolbar, { type BasicTool } from "@/components/editor/toolbar";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import type { EditorVersion } from "@/lib/images";
import type { AiEdit } from "@/lib/transforms/ai";
import type { BasicEdit } from "@/lib/transforms/basic";

type Tool = BasicTool | AiToolOp | "export";
const BASIC_TOOLS = { crop: CropTool, resize: ResizeTool, filters: FiltersTool };

type Props = {
  image: { id: string; title: string; currentVersion: number; versions: EditorVersion[] };
  credits: number;
};

const Editor = ({ image: { id, title, currentVersion, versions }, credits }: Props) => {
  // The version shown as "before": the original until another one is picked.
  const [comparedWith, setComparedWith] = useState(1);
  const [tool, setTool] = useState<Tool | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [running, setRunning] = useState<AiEdit["op"] | null>(null);
  const current = versions.find(({ n }) => n === currentVersion) ?? versions[0];
  const before = versions.find(({ n }) => n === comparedWith);
  if (!current) return null;

  const openTool = (next: Tool | null) => {
    setError(null);
    setTool(next);
  };

  const send = (request: () => ReturnType<typeof saveBasicEditAction>) =>
    startSaving(async () => {
      const result = await request().catch(() => null);
      // A transition again, so the panel closes together with the new version appearing.
      startSaving(() => {
        setError(result?.ok ? null : (result?.message ?? "The edit wasn't saved. Try again."));
        if (result?.ok) setTool(null);
        setRunning(null);
      });
    });

  const save = (edit: BasicEdit) => send(() => saveBasicEditAction({ id, from: current.n, edit }));

  const runAi = (edit: AiEdit) => {
    setError(null);
    setRunning(edit.op);
    send(() => runAiEditAction({ id, from: current.n, edit }));
  };

  const OpenTool = tool && tool !== "export" && !isAiTool(tool) ? BASIC_TOOLS[tool] : null;
  // Another version has another size, so an open panel starts again.
  const toolProps = {
    title,
    version: current,
    busy: saving,
    onCancel: () => openTool(null),
  };

  return (
    // Wide screens: the picture on the left, the open panel and the timeline on the right, so
    // the settings and the picture are visible together. Each tool gives a panel and a picture.
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr]">
      <div className="flex flex-col gap-2 lg:col-span-2">
        <div className="flex flex-wrap justify-between gap-2">
          <Toolbar open={tool} busy={saving} onOpen={openTool} onSave={save} />
          <Button
            variant={tool === "export" ? "default" : "outline"}
            aria-pressed={tool === "export"}
            disabled={saving}
            onClick={() => openTool(tool === "export" ? null : "export")}
          >
            <Download aria-hidden />
            Export
          </Button>
        </div>
        <AiButtons
          source={current}
          credits={credits}
          running={running}
          open={tool}
          busy={saving}
          onOpen={openTool}
          onRun={runAi}
        />
        {error && <FieldError>{error}</FieldError>}
        <p role="status" className="sr-only">
          {saving && !running ? "Saving the edit…" : ""}
        </p>
      </div>
      {OpenTool ? (
        <OpenTool key={current.n} {...toolProps} onSave={save} />
      ) : tool && isAiTool(tool) ? (
        <AiTool key={`${tool}-${current.n}`} {...toolProps} op={tool} onRun={runAi} />
      ) : tool === "export" ? (
        <ExportTool key={current.n} {...toolProps} imageId={id} />
      ) : (
        <CompareSlider
          title={title}
          before={before && before.n !== current.n ? before : null}
          after={current}
        />
      )}
      <Timeline
        imageId={id}
        versions={versions}
        currentVersion={current.n}
        comparedWith={comparedWith}
        busy={saving}
        onCompare={setComparedWith}
      />
    </div>
  );
};

export default Editor;
