import { type BasicEdit, basicEditSchema } from "@/lib/transforms/basic";

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

const describeBasic = ({ op, params }: BasicEdit) => {
  switch (op) {
    case "crop":
      return `Crop to ${params.width} × ${params.height}`;
    case "rotate":
      return `Rotate ${params.angle}°`;
    case "flip":
      return params.direction === "horizontal" ? "Flip horizontally" : "Flip vertically";
    case "resize":
      return `Resize to ${params.length} px ${params.side === "width" ? "wide" : "high"}`;
    case "filters": {
      const { brightness, contrast, saturation, greyscale, sepia } = params;
      const changes = [
        brightness !== 0 && `brightness ${signed(brightness)}`,
        contrast !== 0 && `contrast ${signed(contrast)}`,
        saturation !== 0 && `saturation ${signed(saturation)}`,
        greyscale && "greyscale",
        sepia && "sepia",
      ];
      return `Filters: ${changes.filter(Boolean).join(", ")}`;
    }
  }
};

const AI_NAMES: Record<string, string> = {
  restore: "Restore",
  upscale: "Upscale",
  "background-remove": "Remove background",
};

// A version's edit in words, for the timeline. An edit it doesn't know keeps its own name.
export const describeEdit = (op: string, params: unknown) => {
  if (op === "original") return "Original";
  const name = AI_NAMES[op];
  if (name) return name;
  const basic = basicEditSchema.safeParse({ op, params });
  if (basic.success) return describeBasic(basic.data);
  return op.charAt(0).toUpperCase() + op.slice(1).replaceAll("-", " ");
};
