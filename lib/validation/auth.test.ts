import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";

describe("signUpSchema", () => {
  const valid = { name: "Ada Lovelace", email: "ada@example.com", password: "correct-horse-1" };

  it("accepts a valid sign-up and trims the name", () => {
    const result = signUpSchema.safeParse({ ...valid, name: "  Ada  " });
    expect(result.success).toBe(true);
    expect(result.data?.name).toBe("Ada");
  });

  it("rejects a blank name, a bad email and a short password", () => {
    expect(signUpSchema.safeParse({ ...valid, name: "   " }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...valid, password: "short" }).success).toBe(false);
  });

  it("rejects passwords over 128 characters", () => {
    expect(signUpSchema.safeParse({ ...valid, password: "a".repeat(129) }).success).toBe(false);
  });
});

describe("signInSchema", () => {
  it("needs a password but not a long one (old accounts may have shorter ones)", () => {
    expect(signInSchema.safeParse({ email: "ada@example.com", password: "x" }).success).toBe(true);
    expect(signInSchema.safeParse({ email: "ada@example.com", password: "" }).success).toBe(false);
  });
});
