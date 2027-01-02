import { describe, expect, it } from "vitest";
import { type ExportOptions, exportSchema, planExport } from "@/lib/transforms/export";

const photo = { width: 1200, height: 800 };
const plan = (options: Partial<ExportOptions>, size = photo) =>
  planExport(
    exportSchema.parse({ format: "jpg", quality: 90, longestSide: null, ...options }),
    size,
  );

describe("exports", () => {
  it("become a transformation", () => {
    expect(plan({})).toEqual({ transformation: "f_jpg,q_90", ...photo });
    expect(plan({ format: "webp", quality: 55 })).toMatchObject({ transformation: "f_webp,q_55" });
    // With a quality, Cloudinary would give a PNG fewer colours.
    expect(plan({ format: "png" })).toMatchObject({ transformation: "f_png" });
  });

  it("can be smaller, not larger", () => {
    expect(plan({ longestSide: 600 })).toEqual({
      ...{ transformation: "c_limit,h_600,w_600/f_jpg,q_90", width: 600, height: 400 },
    });
    expect(plan({ longestSide: 1200 })).toMatchObject({ transformation: "f_jpg,q_90" });
    expect(plan({ longestSide: 1201 })).toHaveProperty("message");
    // A very narrow picture keeps at least one pixel.
    expect(plan({ longestSide: 10 }, { width: 5000, height: 20 })).toMatchObject({ height: 1 });
  });

  it("refuse a WebP that's too long", () => {
    const strip = { width: 20_000, height: 100 };
    expect(plan({ format: "webp" }, strip)).toHaveProperty("message");
    expect(plan({ format: "webp", longestSide: 16_383 }, strip)).toHaveProperty("width", 16_383);
    expect(plan({ format: "png" }, strip)).toHaveProperty("width", 20_000);
  });

  it("refuse more than 25 megapixels", () => {
    const huge = { width: 12_213, height: 12_360 };
    expect(plan({}, huge)).toHaveProperty("message");
    expect(plan({ longestSide: 5000 }, huge)).toHaveProperty("height", 5000);
  });

  it("accept only known options", () => {
    const good = { format: "jpg", quality: 90, longestSide: null };
    const bad = [
      { format: "gif" },
      { format: "jpg/e_gen_restore" },
      { quality: 9 },
      { quality: 101 },
      { quality: "90,e_upscale" },
      { longestSide: 0 },
      { longestSide: 1.5 },
      { longestSide: Number.NaN },
      { longestSide: "600/e_upscale" },
    ];
    expect(exportSchema.safeParse(good).success).toBe(true);
    for (const change of bad) {
      expect(exportSchema.safeParse({ ...good, ...change }).success).toBe(false);
    }
  });
});
