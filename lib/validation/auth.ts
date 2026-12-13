import { z } from "zod";

// Shared by the forms (instant feedback) and anything on the server that
// re-checks the same input. Better Auth checks again on its side.
export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(50, "Use 50 characters or fewer"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(128, "Use 128 characters or fewer"),
});

export type SignUpValues = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export type SignInValues = z.infer<typeof signInSchema>;
