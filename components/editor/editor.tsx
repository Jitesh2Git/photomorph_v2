"use client";

import { useState } from "react";
import CompareSlider from "@/components/editor/compare-slider";
import Timeline from "@/components/editor/timeline";
import type { EditorVersion } from "@/lib/images";

type Props = {
  image: { id: string; title: string; currentVersion: number; versions: EditorVersion[] };
};

const Editor = ({ image: { id, title, currentVersion, versions } }: Props) => {
  // The version shown as "before": the original until another one is picked.
  const [comparedWith, setComparedWith] = useState(1);
  const current = versions.find(({ n }) => n === currentVersion) ?? versions[0];
  const before = versions.find(({ n }) => n === comparedWith);
  if (!current) return null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <CompareSlider
        title={title}
        before={before && before.n !== current.n ? before : null}
        after={current}
      />
      <Timeline
        imageId={id}
        versions={versions}
        currentVersion={current.n}
        comparedWith={comparedWith}
        onCompare={setComparedWith}
      />
    </div>
  );
};

export default Editor;
