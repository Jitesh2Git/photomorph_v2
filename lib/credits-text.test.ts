import { expect, it } from "vitest";
import { creditsText } from "@/lib/credits-text";

it("puts a balance in words", () => {
  expect([0, 1, 15, 1500].map(creditsText)).toEqual([
    "0 credits",
    "1 credit",
    "15 credits",
    "1,500 credits",
  ]);
});
