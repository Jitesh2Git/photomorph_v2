import { z } from "zod";
import { MAX_IMAGE_PIXELS } from "@/lib/image-limits";
import type { Size } from "@/lib/transforms/basic";

// The AI edits: what each one accepts, the Cloudinary transformation it becomes, and its
// cost in Cloudinary transformations (LOCKED.md). The browser only ever sends an edit's
// name and params, and uses this table to switch off what can't work.

// `transparent`: parts of the picture are see-through, because its background was removed.
export type AiSource = Size & { transparent: boolean };
type Planned = { transformation: string; cost: number; format: "jpg" | "webp" };

// e_upscale makes both sides 4 times longer.
const UPSCALE = 4;
const MAX_UPSCALE_PIXELS = MAX_IMAGE_PIXELS / UPSCALE ** 2;
const SMALL_PIXELS = 250_000;

const NO_PARAMS = z.object({});
const define = <Schema extends z.ZodType>(
  schema: Schema,
  plan: (params: z.infer<Schema>, source: AiSource) => Planned | { message: string },
) => ({ schema, plan });

// Restore refuses see-through parts, and upscale fills them with white.
const NEEDS_BACKGROUND = {
  message:
    "These edits need the background. Go back to a version from before it was removed to use them.",
};

const restore = define(NO_PARAMS, (_, { transparent }) =>
  transparent ? NEEDS_BACKGROUND : { transformation: "e_gen_restore", cost: 100, format: "jpg" },
);

const upscale = define(NO_PARAMS, (_, { width, height, transparent }) => {
  if (transparent) return NEEDS_BACKGROUND;
  const pixels = width * height;
  if (pixels > MAX_UPSCALE_PIXELS) {
    return { message: "Upscale works on images up to 1.5 megapixels. This one is large already." };
  }
  return { transformation: "e_upscale", cost: pixels < SMALL_PIXELS ? 10 : 100, format: "jpg" };
});

const backgroundRemove = define(NO_PARAMS, (_, { transparent }) =>
  transparent
    ? NEEDS_BACKGROUND
    : // WebP keeps the see-through parts, and is far smaller than PNG.
      { transformation: "e_background_removal", cost: 75, format: "webp" },
);

const AI_EDITS = { restore, upscale, "background-remove": backgroundRemove };

const edit = <Op extends keyof typeof AI_EDITS>(op: Op) =>
  z.object({ op: z.literal(op), params: AI_EDITS[op].schema as (typeof AI_EDITS)[Op]["schema"] });

export const aiEditSchema = z.discriminatedUnion("op", [
  edit("restore"),
  edit("upscale"),
  edit("background-remove"),
]);

export type AiEdit = z.infer<typeof aiEditSchema>;

// Plans an edit that aiEditSchema has checked, or says why it can't be made.
export const planAiEdit = ({ op, params }: AiEdit, source: AiSource) =>
  AI_EDITS[op].plan(params, source);
