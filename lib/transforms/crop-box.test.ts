import { describe, expect, it } from "vitest";
import {
  type Box,
  type Corner,
  largestBox,
  moveBox,
  resizeBox,
  startBox,
} from "@/lib/transforms/crop-box";

const size = { width: 400, height: 300 };
const box = { x: 100, y: 100, width: 100, height: 100 };

describe("the crop box", () => {
  it("moves, and stops at the edges", () => {
    expect(moveBox(box, 10.4, -20, size)).toEqual({ ...box, x: 110, y: 80 });
    expect(moveBox(box, 999, 999, size)).toEqual({ ...box, x: 300, y: 200 });
    expect(moveBox(box, -999, -999, size)).toEqual({ ...box, x: 0, y: 0 });
  });

  it.each<[Corner, Box]>([
    ["se", { x: 100, y: 100, width: 110, height: 120 }],
    ["nw", { x: 110, y: 120, width: 90, height: 80 }],
    ["ne", { x: 100, y: 120, width: 110, height: 80 }],
    ["sw", { x: 110, y: 100, width: 90, height: 120 }],
  ])("resizes from the %s corner", (corner, result) => {
    expect(resizeBox(box, corner, 10, 20, size, null)).toEqual(result);
  });

  it("starts inside the edges, and finds the largest box of a shape", () => {
    expect(startBox(size)).toEqual({ x: 40, y: 30, width: 320, height: 240 });
    expect(largestBox(size, 1)).toEqual({ x: 50, y: 0, width: 300, height: 300 });
    expect(largestBox(size, 16 / 9)).toEqual({ x: 0, y: 37, width: 400, height: 225 });
  });

  it("always stays inside the image, and keeps its shape", () => {
    const corners: Corner[] = ["nw", "ne", "sw", "se"];
    for (const ratio of [null, 1, 4 / 3, 16 / 9, 9 / 16]) {
      for (const corner of corners) {
        for (const dx of [-999, -33, 0, 47, 999]) {
          for (const dy of [-999, -21, 0, 58, 999]) {
            const { x, y, width, height } = resizeBox(box, corner, dx, dy, size, ratio);
            expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
            expect(Math.min(width, height)).toBeGreaterThanOrEqual(1);
            expect(x + width).toBeLessThanOrEqual(size.width);
            expect(y + height).toBeLessThanOrEqual(size.height);
            if (ratio) expect(Math.abs(width - height * ratio)).toBeLessThanOrEqual(ratio + 1);
          }
        }
      }
    }
  });

  it("works on an image of one pixel", () => {
    const one = { width: 1, height: 1 };
    const only = { x: 0, y: 0, width: 1, height: 1 };
    expect(startBox(one)).toEqual(only);
    expect(largestBox(one, 16 / 9)).toEqual(only);
    expect(resizeBox(only, "nw", 5, 5, one, null)).toEqual(only);
  });
});
