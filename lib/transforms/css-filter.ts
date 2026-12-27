import type { BasicEdit } from "@/lib/transforms/basic";

export type Filters = Extract<BasicEdit, { op: "filters" }>["params"];

export const NO_FILTERS: Filters = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  greyscale: false,
  sepia: false,
};

// The filters as CSS, to show them before saving, in the order Cloudinary applies them.
// Contrast and greyscale match the saved result; the others come close.
export const cssFilter = ({ brightness, contrast, saturation, greyscale, sepia }: Filters) =>
  [
    brightness !== 0 && `brightness(${100 + brightness}%)`,
    contrast !== 0 && `contrast(${100 + contrast}%)`,
    saturation !== 0 && `saturate(${100 + saturation}%)`,
    greyscale && "grayscale(1)",
    // The closest to Cloudinary's e_sepia:80, which is a stronger brown than CSS's own.
    sepia && "grayscale(1) sepia(1) hue-rotate(-8deg) saturate(1.8) brightness(0.9) contrast(1.15)",
  ]
    .filter(Boolean)
    .join(" ") || "none";
