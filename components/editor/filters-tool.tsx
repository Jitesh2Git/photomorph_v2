"use client";

import { useState } from "react";
import Panel, { type ToolProps } from "@/components/editor/panel";
import PictureFrame from "@/components/editor/picture-frame";
import VersionPicture from "@/components/editor/version-picture";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import type { BasicEdit } from "@/lib/transforms/basic";
import { cssFilter, type Filters, NO_FILTERS } from "@/lib/transforms/css-filter";

const LEVELS = ["brightness", "contrast", "saturation"] as const;
const SWITCHES = ["greyscale", "sepia"] as const;
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type Props = ToolProps & { onSave: (edit: BasicEdit) => void };

const FiltersTool = ({ title, version, busy, onSave, onCancel }: Props) => {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const changed = Object.values(filters).some(Boolean);

  return (
    <>
      <Panel
        label="Filters"
        save="Save filters"
        busy={busy}
        canSave={changed}
        onSave={() => onSave({ op: "filters", params: filters })}
        onCancel={onCancel}
      >
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
          {LEVELS.map((name) => (
            <Field key={name}>
              <div className="flex justify-between gap-2">
                <FieldLabel htmlFor={`filter-${name}`}>{capital(name)}</FieldLabel>
                <output htmlFor={`filter-${name}`} className="text-sm text-muted-foreground">
                  {filters[name]}
                </output>
              </div>
              <input
                id={`filter-${name}`}
                type="range"
                min={-99}
                max={100}
                value={filters[name]}
                disabled={busy}
                onChange={(event) => setFilters({ ...filters, [name]: event.target.valueAsNumber })}
                className="h-6 w-full accent-primary"
              />
            </Field>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-6">
          {SWITCHES.map((name) => (
            <div key={name} className="flex items-center gap-2">
              <Checkbox
                id={`filter-${name}`}
                checked={filters[name]}
                disabled={busy}
                onCheckedChange={(checked) => setFilters({ ...filters, [name]: checked === true })}
              />
              <FieldLabel htmlFor={`filter-${name}`}>{capital(name)}</FieldLabel>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || !changed}
            onClick={() => setFilters(NO_FILTERS)}
          >
            Reset
          </Button>
        </div>
      </Panel>
      <PictureFrame size={version}>
        <VersionPicture
          src={version.previewUrl}
          alt={title}
          style={{ filter: cssFilter(filters) }}
        />
      </PictureFrame>
    </>
  );
};

export default FiltersTool;
