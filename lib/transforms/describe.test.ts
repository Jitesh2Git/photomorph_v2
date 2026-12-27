import { describe, expect, it } from "vitest";
import { describeEdit } from "@/lib/transforms/describe";

describe("describeEdit", () => {
  it.each([
    ["original", {}, "Original"],
    ["crop", { x: 1, y: 2, width: 400, height: 300 }, "Crop to 400 × 300"],
    ["rotate", { angle: 90 }, "Rotate 90°"],
    ["flip", { direction: "horizontal" }, "Flip horizontally"],
    ["flip", { direction: "vertical" }, "Flip vertically"],
    ["resize", { side: "width", length: 800 }, "Resize to 800 px wide"],
    ["background-remove", {}, "Remove background"],
    ["fill", { shape: "16:9", prompt: "a beach" }, "Fill to 16:9 with “a beach”"],
    ["fill", { shape: "1:1" }, "Fill to 1:1"],
    ["remove", { prompt: "car", all: true }, "Remove every “car”"],
    ["recolor", { prompt: "hat", color: "ff0000", all: false }, "Recolour “hat” to #ff0000"],
    ["object-replace", { from: "bee", to: "bird" }, "Replace “bee” with “bird”"],
    ["background-replace", {}, "Replace background"],
    ["resize", { side: "height", length: 600 }, "Resize to 600 px high"],
    [
      "filters",
      { brightness: 10, contrast: -5, sepia: true },
      "Filters: brightness +10, contrast -5, sepia",
    ],
  ])("puts %s %j in words", (op, params, words) => {
    expect(describeEdit(op, params)).toBe(words);
  });

  it("uses the edit's name when it can't read more", () => {
    expect(describeEdit("something-new", {})).toBe("Something new");
    expect(describeEdit("crop", { width: "wide" })).toBe("Crop");
  });
});
