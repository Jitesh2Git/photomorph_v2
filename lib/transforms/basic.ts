import { z } from "zod";
import { MAX_IMAGE_PIXELS } from "@/lib/image-limits";

// The basic edits: what each one accepts, and the Cloudinary transformation it becomes.
// The browser only ever sends an edit's name and params; the server builds the rest.
export type Size = { width: number; height: number };

// The transformation and the size after it, or why this edit can't be made.
type Built = (Size & { transformation: string }) | { message: string };

const define = <Schema extends z.ZodType>(
  schema: Schema,
  build: (params: z.infer<Schema>, size: Size) => Built,
) => ({ schema, build });

const pixels = z.number().int().min(1).max(MAX_IMAGE_PIXELS);
const offset = z.number().int().min(0).max(MAX_IMAGE_PIXELS);
// 0 changes nothing.
const level = z.number().int().min(-99).max(100).default(0);

const crop = define(
  // In pixels of the version being edited, from its top left corner.
  z.object({ x: offset, y: offset, width: pixels, height: pixels }),
  ({ x, y, width, height }, size) => {
    if (x + width > size.width || y + height > size.height) {
      return { message: "The crop doesn't fit inside the image." };
    }
    if (width === size.width && height === size.height) {
      return { message: "Choose a smaller area to crop." };
    }
    return {
      transformation: `c_crop,g_north_west,h_${height},w_${width},x_${x},y_${y}`,
      width,
      height,
    };
  },
);

const rotate = define(
  // Clockwise.
  z.object({ angle: z.union([z.literal(90), z.literal(180), z.literal(270)]) }),
  ({ angle }, { width, height }) => ({
    transformation: `a_${angle}`,
    ...(angle === 180 ? { width, height } : { width: height, height: width }),
  }),
);

const flip = define(
  z.object({ direction: z.enum(["horizontal", "vertical"]) }),
  ({ direction }, size) => ({
    transformation: direction === "horizontal" ? "a_hflip" : "a_vflip",
    ...size,
  }),
);

const resize = define(
  // One side; the other follows, so the image keeps its proportions.
  z.object({ side: z.enum(["width", "height"]), length: pixels }),
  ({ side, length }, size) => {
    const other = (from: number, to: number) => Math.max(1, Math.round((to * length) / from));
    const width = side === "width" ? length : other(size.height, size.width);
    const height = side === "height" ? length : other(size.width, size.height);
    if (width === size.width && height === size.height) {
      return { message: "The image already has this size." };
    }
    if (width * height > MAX_IMAGE_PIXELS) {
      return { message: "That's too large. An image can have up to 25 megapixels." };
    }
    return { transformation: `c_scale,h_${height},w_${width}`, width, height };
  },
);

const filters = define(
  z.object({
    brightness: level,
    contrast: level,
    saturation: level,
    greyscale: z.boolean().default(false),
    // On or off: Cloudinary's lower levels turn a photo yellow instead of less brown.
    sepia: z.boolean().default(false),
  }),
  ({ brightness, contrast, saturation, greyscale, sepia }, size) => {
    const effects = [
      brightness !== 0 && `e_brightness:${brightness}`,
      // Linear is the same sum as the browser's own contrast filter, so previews match.
      contrast !== 0 && `e_contrast:level_${100 + contrast};type_linear`,
      saturation !== 0 && `e_saturation:${saturation}`,
      greyscale && "e_grayscale",
      sepia && "e_sepia:80",
    ].filter((effect) => effect !== false);
    if (effects.length === 0) return { message: "Change at least one filter." };
    return { transformation: effects.join("/"), ...size };
  },
);

const BASIC_EDITS = { crop, rotate, flip, resize, filters };

const edit = <Op extends keyof typeof BASIC_EDITS>(op: Op) =>
  z.object({
    op: z.literal(op),
    params: BASIC_EDITS[op].schema as (typeof BASIC_EDITS)[Op]["schema"],
  });

export const basicEditSchema = z.discriminatedUnion("op", [
  edit("crop"),
  edit("rotate"),
  edit("flip"),
  edit("resize"),
  edit("filters"),
]);

export type BasicEdit = z.infer<typeof basicEditSchema>;

// Builds an edit that basicEditSchema has checked, for a version of this size.
export const buildBasicEdit = ({ op, params }: BasicEdit, size: Size): Built => {
  // `op` and `params` belong together (the schema made sure), which TypeScript can't see.
  const { build } = BASIC_EDITS[op] as {
    build: (params: BasicEdit["params"], size: Size) => Built;
  };
  // Only the size: a version passed here has a transformation too, which would end up in
  // the result.
  return build(params, { width: size.width, height: size.height });
};
