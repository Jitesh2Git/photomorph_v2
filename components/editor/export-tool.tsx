"use client";

import { useState, useTransition } from "react";
import { exportVersionAction } from "@/app/library/[id]/actions";
import Panel, { type ToolProps } from "@/components/editor/panel";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveFile } from "@/lib/save-file";
import {
  EXPORT_FORMATS,
  type ExportOptions,
  exportSchema,
  MAX_QUALITY,
  MIN_QUALITY,
  planExport,
} from "@/lib/transforms/export";
import { zipNames } from "@/lib/zip";

const NAMES = { jpg: "JPG", png: "PNG", webp: "WebP" };
const ABOUT = {
  jpg: "Small, and opens everywhere.",
  png: "Keeps every detail, but photos become large files.",
  webp: "Smaller than JPG. Some older apps can't open it.",
};
const MEGABYTE = 1024 * 1024;
const sizeOf = (bytes: number) =>
  bytes < MEGABYTE ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / MEGABYTE).toFixed(1)} MB`;

type Props = Omit<ToolProps, "version"> & {
  imageId: string;
  version: ToolProps["version"] & { transparent: boolean };
};

const ExportTool = ({ imageId, title, version, busy, onCancel }: Props) => {
  // A JPG would lose the see-through parts.
  const [format, setFormat] = useState<ExportOptions["format"]>(
    version.transparent ? "png" : "jpg",
  );
  const [quality, setQuality] = useState(90);
  const [side, setSide] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [exporting, startExport] = useTransition();
  const working = busy || exporting;

  // The same checks as the server.
  const longestSide = side.trim() === "" ? null : Number(side);
  const parsed = exportSchema.safeParse({ format, quality, longestSide });
  const plan = parsed.success ? planExport(parsed.data, version) : null;
  const problem = parsed.error?.issues[0]?.message ?? (plan && "message" in plan && plan.message);

  const run = () =>
    startExport(async () => {
      if (!parsed.success) return;
      setError(null);
      setDone("");
      try {
        const result = await exportVersionAction({
          id: imageId,
          n: version.n,
          options: parsed.data,
        });
        if (!result.ok) return setError(result.message);
        const { url, width, height, bytes } = result.file;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Cloudinary answered ${response.status}`);
        const [name = "image"] = zipNames([result.file]);
        saveFile(await response.blob(), name);
        setDone(`Downloaded: ${width} × ${height}, ${sizeOf(bytes)}.`);
      } catch {
        setError("The file couldn't be downloaded. Try again.");
      }
    });

  return (
    <>
      <Panel
        label="Export"
        save="Download"
        saving="Making the file…"
        busy={working}
        canSave={!problem}
        onSave={run}
        onCancel={onCancel}
      >
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Format</legend>
          {EXPORT_FORMATS.map((name) => (
            <Button
              key={name}
              type="button"
              size="sm"
              variant={name === format ? "default" : "outline"}
              aria-pressed={name === format}
              disabled={working}
              onClick={() => setFormat(name)}
            >
              {NAMES[name]}
            </Button>
          ))}
        </fieldset>
        <FieldDescription>
          {ABOUT[format]}
          {format === "jpg" && version.transparent && " The see-through parts become white."}
        </FieldDescription>
        {format !== "png" && (
          <Field>
            <div className="flex justify-between gap-2">
              <FieldLabel htmlFor="export-quality">Quality</FieldLabel>
              <output htmlFor="export-quality" className="text-sm text-muted-foreground">
                {quality}
              </output>
            </div>
            <input
              id="export-quality"
              type="range"
              min={MIN_QUALITY}
              max={MAX_QUALITY}
              value={quality}
              disabled={working}
              onChange={(event) => setQuality(event.target.valueAsNumber)}
              className="h-6 w-full accent-primary"
            />
          </Field>
        )}
        <Field data-invalid={Boolean(problem)}>
          <FieldLabel htmlFor="export-side">Longest side, in pixels</FieldLabel>
          <Input
            id="export-side"
            type="number"
            inputMode="numeric"
            min={1}
            placeholder={String(Math.max(version.width, version.height))}
            value={side}
            disabled={working}
            onChange={(event) => setSide(event.target.value)}
            aria-invalid={Boolean(problem)}
          />
          {problem ? (
            <FieldError>{problem}</FieldError>
          ) : (
            plan &&
            "width" in plan && (
              <FieldDescription>
                The file will be {plan.width} × {plan.height}.
              </FieldDescription>
            )
          )}
        </Field>
        {error && <FieldError>{error}</FieldError>}
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {done}
        </p>
      </Panel>
      <PictureFrame size={version}>
        <VersionPicture src={version.previewUrl} alt={title} />
      </PictureFrame>
    </>
  );
};

export default ExportTool;
