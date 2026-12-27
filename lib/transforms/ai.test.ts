import { describe, expect, it } from "vitest";
import { aiEditSchema, planAiEdit } from "@/lib/transforms/ai";

const photo = { width: 1200, height: 800, transparent: false };
const cutOut = { ...photo, transparent: true };
const plan = (op: string, source = photo) =>
  planAiEdit(aiEditSchema.parse({ op, params: {} }), source);

describe("AI edits", () => {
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
