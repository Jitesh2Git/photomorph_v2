"use client";

import { useState, useTransition } from "react";
import { goToVersionAction } from "@/app/library/[id]/actions";
import LocalTime from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { creditsText } from "@/lib/credits-text";
import type { EditorVersion } from "@/lib/images";

type Props = {
  imageId: string;
  versions: EditorVersion[];
  currentVersion: number;
  comparedWith: number;
  // An edit is being saved.
  busy: boolean;
  onCompare: (n: number) => void;
};

const Timeline = ({ imageId, versions, currentVersion, comparedWith, busy, onCompare }: Props) => {
  const [error, setError] = useState<string | null>(null);
  const [pending, startChange] = useTransition();

  const goTo = (n: number) =>
    startChange(async () => {
      const result = await goToVersionAction({ id: imageId, n }).catch(() => null);
      setError(result?.ok ? null : (result?.message ?? "That didn't work. Try again."));
    });

  return (
    <section aria-label="Versions" className="flex flex-col gap-3 lg:col-start-2">
      <h2 className="font-heading text-lg font-medium">Versions</h2>
      {error && <FieldError>{error}</FieldError>}
      <ol className="flex flex-col gap-2">
        {versions.toReversed().map(({ n, label, parent, cost, createdAt, width, height }) => {
          const isCurrent = n === currentVersion;
          return (
            <li
              key={n}
              aria-current={isCurrent ? "true" : undefined}
              className="flex flex-col gap-2 rounded-lg border p-3 aria-current:border-primary"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium break-words">{label}</p>
                {isCurrent && (
                  <span className="rounded-md bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">
                    Current
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Version {n}
                {/* Only worth saying when it isn't simply the version before. */}
                {parent !== null && parent !== n - 1 && `, made from version ${parent}`} · {width} ×{" "}
                {height}
                {cost > 0 && ` · ${creditsText(cost)}`} · <LocalTime date={createdAt} />
              </p>
              {!isCurrent && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={n === comparedWith ? "default" : "outline"}
                    size="sm"
                    aria-pressed={n === comparedWith}
                    onClick={() => onCompare(n)}
                  >
                    Compare<span className="sr-only"> with version {n}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending || busy}
                    onClick={() => goTo(n)}
                  >
                    Go to this version<span className="sr-only"> ({n})</span>
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default Timeline;
