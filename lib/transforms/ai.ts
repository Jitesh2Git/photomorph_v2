import { z } from "zod";
import { MAX_IMAGE_PIXELS } from "@/lib/image-limits";
import type { Size } from "@/lib/transforms/basic";

// The AI edits: what each one accepts, the Cloudinary transformation it becomes, and its
// cost in Cloudinary transformations and its price in credits (LOCKED.md). The browser only
// ever sends an edit's name and params, and uses this table to show prices and to switch off
// what can't work.

// `transparent`: parts of the picture are see-through, because its background was removed.
export type AiSource = Size & { transparent: boolean };
type Problem = { message: string };
type Planned = {
  transformation: string;
  cost: number;
  format: "jpg" | "webp";
  // What to say when Cloudinary refuses, if there's a likely reason.
  ifRefused?: string;
};

export const MAX_PROMPT_LENGTH = 100;

// Letters of any language, digits, spaces, hyphens and apostrophes. Not the characters that
// mean something in a transformation (, ; : / _ ( ) $ and others), so a prompt can never add
// a second effect.
const prompt = z
  .string()
  .transform((text) => text.replaceAll("’", "'").replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "Type a word or two.")
      .max(MAX_PROMPT_LENGTH, `Use ${MAX_PROMPT_LENGTH} characters or fewer.`)
      .regex(
        /^[\p{L}\p{M}\p{N}' -]+$/u,
        "Use only letters, numbers, spaces, hyphens and apostrophes.",
      )
      .regex(/[\p{L}\p{N}]/u, "Type a word or two."),
  );
// Left empty means no prompt.
const optionalPrompt = z
  .union([
    z
      .string()
      .regex(/^\s*$/)
      .transform(() => undefined),
    prompt,
  ])
  .optional();

// Width by height.
export const FILL_SHAPES = {
  "1:1": 1,
  "4:3": 4 / 3,
  "3:4": 3 / 4,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
} as const;
export type FillShape = keyof typeof FILL_SHAPES;

// The picture keeps its size; the shape comes from adding to two of its sides.
export const fillSize = ({ width, height }: Size, shape: FillShape): Size => {
  const ratio = FILL_SHAPES[shape];
  return width / height < ratio
    ? { width: Math.round(height * ratio), height }
    : { width, height: Math.round(width / ratio) };
};

// e_upscale makes both sides 4 times longer.
const UPSCALE = 4;
const MAX_UPSCALE_PIXELS = MAX_IMAGE_PIXELS / UPSCALE ** 2;
const SMALL_PIXELS = 250_000;

const define = <Schema extends z.ZodType>(edit: {
  schema: Schema;
  // What the user pays. `cost` below is what it uses at Cloudinary.
  credits: number;
  // Cloudinary refuses see-through parts, or fills them with white.
  needsBackground: boolean;
  // A reason that has nothing to do with the params.
  problem?: (source: Size) => Problem | null;
  plan: (params: z.infer<Schema>, source: Size) => Planned | Problem;
}) => edit;

const NO_PARAMS = z.object({});
const every = (all: boolean) => (all ? ";multiple_true" : "");

const AI_EDITS = {
  restore: define({
    credits: 2,
    schema: NO_PARAMS,
    needsBackground: true,
    plan: () => ({ transformation: "e_gen_restore", cost: 100, format: "jpg" }),
  }),
  upscale: define({
    credits: 1,
    schema: NO_PARAMS,
    needsBackground: true,
    problem: ({ width, height }) =>
      width * height > MAX_UPSCALE_PIXELS
        ? { message: "Upscale works on images up to 1.5 megapixels. This one is large already." }
        : null,
    plan: (_, { width, height }) => ({
      transformation: "e_upscale",
      cost: width * height < SMALL_PIXELS ? 10 : 100,
      format: "jpg",
    }),
  }),
  "background-remove": define({
    credits: 2,
    schema: NO_PARAMS,
    needsBackground: true,
    // WebP keeps the see-through parts, and is far smaller than PNG.
    plan: () => ({ transformation: "e_background_removal", cost: 75, format: "webp" }),
  }),
  fill: define({
    credits: 1,
    schema: z.object({
      shape: z.enum(Object.keys(FILL_SHAPES) as [FillShape, ...FillShape[]]),
      prompt: optionalPrompt,
    }),
    needsBackground: true,
    plan: ({ shape, prompt }, source) => {
      const { width, height } = fillSize(source, shape);
      if (width - source.width < 2 && height - source.height < 2) {
        return { message: "The image already has this shape." };
      }
      if (width * height > MAX_IMAGE_PIXELS) {
        return { message: "The result would be over 25 megapixels. Resize the image first." };
      }
      const what = prompt ? `:prompt_${prompt}` : "";
      return {
        transformation: `b_gen_fill${what},c_pad,h_${height},w_${width}`,
        cost: 50,
        format: "jpg",
      };
    },
  }),
  remove: define({
    credits: 1,
    schema: z.object({ prompt, all: z.boolean() }),
    needsBackground: true,
    plan: ({ prompt, all }) => ({
      transformation: `e_gen_remove:prompt_${prompt}${every(all)}`,
      cost: 50,
      format: "jpg",
    }),
  }),
  recolor: define({
    credits: 1,
    schema: z.object({ prompt, color: z.string().regex(/^[0-9a-f]{6}$/), all: z.boolean() }),
    needsBackground: true,
    plan: ({ prompt, color, all }) => ({
      transformation: `e_gen_recolor:prompt_${prompt};to-color_${color}${every(all)}`,
      cost: 50,
      format: "jpg",
    }),
  }),
  "object-replace": define({
    credits: 3,
    schema: z.object({ from: prompt, to: prompt }),
    needsBackground: true,
    plan: ({ from, to }) => ({
      transformation: `e_gen_replace:from_${from};to_${to}`,
      cost: 120,
      format: "jpg",
      ifRefused: `The AI couldn't find “${from}” in the picture. Try another word for it.`,
    }),
  }),
  "background-replace": define({
    credits: 5,
    schema: z.object({ prompt: optionalPrompt }),
    // A cut-out gets a new background.
    needsBackground: false,
    plan: ({ prompt }) => ({
      transformation: `e_gen_background_replace${prompt ? `:prompt_${prompt}` : ""}`,
      cost: 230,
      format: "jpg",
    }),
  }),
};

export type AiOp = keyof typeof AI_EDITS;

export const priceOf = (op: AiOp) => AI_EDITS[op].credits;

const edit = <Op extends AiOp>(op: Op) =>
  z.object({ op: z.literal(op), params: AI_EDITS[op].schema as (typeof AI_EDITS)[Op]["schema"] });

export const aiEditSchema = z.discriminatedUnion("op", [
  edit("restore"),
  edit("upscale"),
  edit("background-remove"),
  edit("fill"),
  edit("remove"),
  edit("recolor"),
  edit("object-replace"),
  edit("background-replace"),
]);

export type AiEdit = z.infer<typeof aiEditSchema>;

// Why this edit can't work on a version, whatever its params, or null.
export const aiProblem = (op: AiOp, { transparent, width, height }: AiSource): Problem | null => {
  const { needsBackground, problem } = AI_EDITS[op];
  if (transparent && needsBackground) {
    return {
      message:
        "Most AI edits need the background. Go back to a version from before it was removed to use them.",
    };
  }
  return problem?.({ width, height }) ?? null;
};

// Plans an edit that aiEditSchema has checked, or says why it can't be made.
export const planAiEdit = ({ op, params }: AiEdit, source: AiSource): Planned | Problem => {
  // `op` and `params` belong together (the schema made sure), which TypeScript can't see.
  const { plan } = AI_EDITS[op] as {
    plan: (params: AiEdit["params"], source: Size) => Planned | Problem;
  };
  return aiProblem(op, source) ?? plan(params, source);
};
