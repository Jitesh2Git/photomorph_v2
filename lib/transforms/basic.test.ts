import { describe, expect, it } from "vitest";
import { basicEditSchema, buildBasicEdit } from "@/lib/transforms/basic";

const size = { width: 800, height: 600 };
// What a request with these values becomes: checked first, then built.
const build = (op: string, params: object, from = size) =>
  buildBasicEdit(basicEditSchema.parse({ op, params }), from);
const accepts = (op: string, params: unknown) => basicEditSchema.safeParse({ op, params }).success;

describe("crop", () => {
  it("cuts out a box inside the image", () => {
    expect(build("crop", { x: 10, y: 20, width: 790, height: 580 })).toEqual({
      transformation: "c_crop,g_north_west,h_580,w_790,x_10,y_20",
      width: 790,
      height: 580,
    });
  });

  it("refuses a box outside the image, or all of it", () => {
    expect(build("crop", { x: 11, y: 0, width: 790, height: 1 })).toHaveProperty("message");
    expect(build("crop", { x: 0, y: 1, width: 1, height: 600 })).toHaveProperty("message");
    expect(build("crop", { x: 0, y: 0, ...size })).toHaveProperty("message");
  });
});

describe("rotate and flip", () => {
  it("swap the sides for a quarter turn only", () => {
    const turned = { width: 600, height: 800 };
    expect(build("rotate", { angle: 90 })).toEqual({ transformation: "a_90", ...turned });
    expect(build("rotate", { angle: 270 })).toEqual({ transformation: "a_270", ...turned });
    expect(build("rotate", { angle: 180 })).toEqual({ transformation: "a_180", ...size });
    expect(build("flip", { direction: "horizontal" })).toEqual({
      transformation: "a_hflip",
      ...size,
    });
  });
});

describe("resize", () => {
  it("keeps the proportions", () => {
    const half = { transformation: "c_scale,h_300,w_400", width: 400, height: 300 };
    expect(build("resize", { side: "width", length: 400 })).toEqual(half);
    expect(build("resize", { side: "height", length: 300 })).toEqual(half);
    // Never down to nothing.
    const line = { width: 5000, height: 2 };
    expect(build("resize", { side: "width", length: 10 }, line)).toMatchObject({ height: 1 });
  });

  it("refuses the same size, and more than 25 megapixels", () => {
    expect(build("resize", { side: "width", length: 800 })).toHaveProperty("message");
    expect(build("resize", { side: "width", length: 5773 })).toMatchObject({ width: 5773 });
    expect(build("resize", { side: "width", length: 5774 })).toHaveProperty("message");
  });
});

describe("filters", () => {
  it("leaves out what doesn't change", () => {
    expect(build("filters", { brightness: 10, contrast: -20 })).toEqual({
      transformation: "e_brightness:10/e_contrast:level_80;type_linear",
      ...size,
    });
    expect(build("filters", { saturation: -5, greyscale: true, sepia: true })).toMatchObject({
      transformation: "e_saturation:-5/e_grayscale/e_sepia:80",
    });
    expect(build("filters", {})).toHaveProperty("message");
  });
});

describe("basicEditSchema", () => {
  it("refuses anything but known edits with whole numbers in range", () => {
    expect(accepts("rotate", { angle: 45 })).toBe(false);
    expect(accepts("rotate", { angle: "90/e_gen_restore" })).toBe(false);
    expect(accepts("flip", { direction: "hflip" })).toBe(false);
    expect(accepts("crop", { x: -1, y: 0, width: 5, height: 5 })).toBe(false);
    expect(accepts("crop", { x: 0.5, y: 0, width: 5, height: 5 })).toBe(false);
    expect(accepts("resize", { side: "width", length: 0 })).toBe(false);
    expect(accepts("filters", { brightness: -100 })).toBe(false);
    expect(accepts("filters", { sepia: 5 })).toBe(false);
    expect(accepts("e_gen_restore", {})).toBe(false);
    expect(accepts("constructor", {})).toBe(false);
  });

  it("drops anything extra", () => {
    const extra = { angle: 90, transformation: "e_gen_restore" };
    expect(basicEditSchema.parse({ op: "rotate", params: extra }).params).toEqual({ angle: 90 });
  });
});
