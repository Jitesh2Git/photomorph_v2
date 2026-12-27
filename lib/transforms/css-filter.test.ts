import { expect, it } from "vitest";
import { cssFilter, NO_FILTERS } from "@/lib/transforms/css-filter";

it("writes the changed filters as CSS, in Cloudinary's order", () => {
  expect(cssFilter(NO_FILTERS)).toBe("none");
  expect(cssFilter({ ...NO_FILTERS, saturation: 100, contrast: -99, brightness: 20 })).toBe(
    "brightness(120%) contrast(1%) saturate(200%)",
  );
  expect(cssFilter({ ...NO_FILTERS, greyscale: true })).toBe("grayscale(1)");
});
