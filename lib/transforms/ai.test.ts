import { describe, expect, it } from "vitest";
import { aiEditSchema, aiProblem, fillSize, planAiEdit, priceOf } from "@/lib/transforms/ai";

const photo = { width: 1200, height: 800, transparent: false };
const cutOut = { ...photo, transparent: true };
const plan = (op: string, source = photo, params: object = {}) =>
  planAiEdit(aiEditSchema.parse({ op, params }), source);
const accepts = (op: string, params: object) => aiEditSchema.safeParse({ op, params }).success;

describe("AI edits", () => {
  it("have the prices in LOCKED.md", () => {
    expect(priceOf("restore")).toBe(2);
    expect(priceOf("upscale")).toBe(1);
    expect(priceOf("background-remove")).toBe(2);
    expect(priceOf("fill")).toBe(1);
    expect(priceOf("remove")).toBe(1);
    expect(priceOf("recolor")).toBe(1);
    expect(priceOf("object-replace")).toBe(3);
    expect(priceOf("background-replace")).toBe(5);
  });

  it("know their transformation and cost", () => {
    expect(plan("restore")).toMatchObject({ transformation: "e_gen_restore", cost: 100 });
    expect(plan("upscale")).toMatchObject({ transformation: "e_upscale", cost: 100 });
    expect(plan("upscale", { ...photo, width: 400, height: 600 })).toMatchObject({ cost: 10 });
    expect(plan("background-remove")).toMatchObject({
      transformation: "e_background_removal",
      cost: 75,
    });
  });

  it("refuse what can't work", () => {
    expect(plan("restore", cutOut)).toHaveProperty("message");
    expect(plan("background-remove", cutOut)).toHaveProperty("message");
    expect(plan("upscale", cutOut)).toHaveProperty("message");
    // 16 times the pixels must stay within 25 megapixels.
    expect(plan("upscale", { ...photo, width: 1250, height: 1250 })).toHaveProperty("cost");
    expect(plan("upscale", { ...photo, width: 1250, height: 1251 })).toHaveProperty("message");
  });

  it("accept only known edits, and drop anything extra", () => {
    expect(aiEditSchema.safeParse({ op: "e_gen_restore", params: {} }).success).toBe(false);
    expect(aiEditSchema.safeParse({ op: "crop", params: {} }).success).toBe(false);
    expect(aiEditSchema.parse({ op: "restore", params: { prompt: "x/e_y" } }).params).toEqual({});
  });
});

describe("AI edits with a prompt", () => {
  const all = false;

  it.each([
    ["fill", { shape: "16:9" }, "b_gen_fill,c_pad,h_800,w_1422", 50],
    ["fill", { shape: "1:1", prompt: " " }, "b_gen_fill,c_pad,h_1200,w_1200", 50],
    ["fill", { shape: "9:16", prompt: "sea" }, "b_gen_fill:prompt_sea,c_pad,h_2133,w_1200", 50],
    ["remove", { prompt: "red car", all }, "e_gen_remove:prompt_red car", 50],
    ["remove", { prompt: "cat", all: true }, "e_gen_remove:prompt_cat;multiple_true", 50],
    [
      "recolor",
      { prompt: "hat", color: "ff00aa", all: true },
      "e_gen_recolor:prompt_hat;to-color_ff00aa;multiple_true",
      50,
    ],
    ["object-replace", { from: "bee", to: "a bird" }, "e_gen_replace:from_bee;to_a bird", 120],
    ["background-replace", {}, "e_gen_background_replace", 230],
    [
      "background-replace",
      { prompt: "l'été  à-la plage " },
      "e_gen_background_replace:prompt_l'été à-la plage",
      230,
    ],
  ])("%s %j", (op, params, transformation, cost) => {
    expect(plan(op, photo, params)).toMatchObject({ transformation, cost, format: "jpg" });
  });

  it("refuse any prompt that could add to the transformation", () => {
    for (const sign of [
      ",",
      ";",
      ":",
      "/",
      "\\",
      "_",
      "(",
      ")",
      "$",
      "%",
      "=",
      "!",
      "<",
      "|",
      ".",
    ]) {
      const prompt = `car${sign}e_upscale`;
      expect(accepts("remove", { prompt, all }), sign).toBe(false);
      expect(accepts("fill", { shape: "1:1", prompt }), sign).toBe(false);
      expect(accepts("recolor", { prompt, color: "ff0000", all }), sign).toBe(false);
      expect(accepts("object-replace", { from: prompt, to: "x" }), sign).toBe(false);
      expect(accepts("object-replace", { from: "x", to: prompt }), sign).toBe(false);
      expect(accepts("background-replace", { prompt }), sign).toBe(false);
    }
    // A line break becomes a space.
    expect(plan("remove", photo, { prompt: "red\ncar", all })).toMatchObject({
      transformation: "e_gen_remove:prompt_red car",
    });
  });

  it("refuse other params that make no sense", () => {
    for (const prompt of ["", "  ", "'-", "a".repeat(101), 5, null]) {
      expect(accepts("remove", { prompt, all })).toBe(false);
    }
    expect(accepts("remove", { prompt: "a".repeat(100), all })).toBe(true);
    for (const color of ["red", "#ff0000", "ff0000;x", "FF000"]) {
      expect(accepts("recolor", { prompt: "hat", color, all })).toBe(false);
    }
    for (const shape of ["2:1", "toString", null]) expect(accepts("fill", { shape })).toBe(false);
  });

  it("fill keeps the picture's size, and stays within 25 megapixels", () => {
    expect(fillSize({ width: 600, height: 800 }, "4:3")).toEqual({ width: 1067, height: 800 });
    expect(plan("fill", { ...photo, height: 1200 }, { shape: "1:1" })).toHaveProperty("message");
    const large = { ...photo, width: 5700, height: 3800 };
    expect(plan("fill", large, { shape: "1:1" })).toHaveProperty("message");
  });

  it("only replacing the background works on a cut-out", () => {
    expect(aiProblem("background-replace", cutOut)).toBeNull();
    for (const op of ["fill", "remove", "recolor", "object-replace"] as const) {
      expect(aiProblem(op, cutOut)).not.toBeNull();
      expect(aiProblem(op, photo)).toBeNull();
    }
  });
});
