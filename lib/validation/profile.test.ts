import { describe, expect, it } from "vitest";
import { changePasswordSchema, profileSchema } from "@/lib/validation/profile";

describe("profileSchema username", () => {
  const check = (username: string) => profileSchema.safeParse({ name: "Ada", username }).success;

  it("accepts letters, digits, _ and . (3–30 characters)", () => {
    expect(check("ada")).toBe(true);
    expect(check("Ada.Lovelace_1815")).toBe(true);
    expect(check("a".repeat(30))).toBe(true);
  });

  it("rejects too short, too long and other characters", () => {
    expect(check("ab")).toBe(false);
    expect(check("a".repeat(31))).toBe(false);
    expect(check("ada!")).toBe(false);
    expect(check("ada lovelace")).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  const valid = {
    currentPassword: "old-password-1",
    newPassword: "new-password-1",
    confirmPassword: "new-password-1",
    revokeOtherSessions: true,
  };

  it("accepts matching passwords", () => {
    expect(changePasswordSchema.safeParse(valid).success).toBe(true);
  });

  it("puts a mismatch on the confirm field", () => {
    const result = changePasswordSchema.safeParse({ ...valid, confirmPassword: "different-1" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });
});
