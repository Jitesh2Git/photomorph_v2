import { type AiEdit, aiEditSchema } from "@/lib/transforms/ai";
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

const describeAi = ({ op, params }: AiEdit) => {
  switch (op) {
    case "restore":
      return "Restore";
    case "upscale":
      return "Upscale";
    case "background-remove":
      return "Remove background";
    case "fill":
      return `Fill to ${params.shape}${params.prompt ? ` with “${params.prompt}”` : ""}`;
    case "remove":
      return `Remove ${params.all ? "every " : ""}“${params.prompt}”`;
    case "recolor":
      return `Recolour ${params.all ? "every " : ""}“${params.prompt}” to #${params.color}`;
    case "object-replace":
      return `Replace “${params.from}” with “${params.to}”`;
    case "background-replace":
      return `Replace background${params.prompt ? ` with “${params.prompt}”` : ""}`;
  }
};

// A version's edit in words, for the timeline. An edit it doesn't know keeps its own name.
export const describeEdit = (op: string, params: unknown) => {
  if (op === "original") return "Original";
  const basic = basicEditSchema.safeParse({ op, params });
  if (basic.success) return describeBasic(basic.data);
  const ai = aiEditSchema.safeParse({ op, params });
  if (ai.success) return describeAi(ai.data);
  return op.charAt(0).toUpperCase() + op.slice(1).replaceAll("-", " ");
};
