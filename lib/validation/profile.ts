import { z } from "zod";

export const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(50, "Use 50 characters or fewer"),
  // Same rules as Better Auth's username plugin; it saves the lowercase form.
  username: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters")
    .max(30, "Use 30 characters or fewer")
    .regex(/^[a-zA-Z0-9_.]+$/, "Use only letters, numbers, _ and ."),
});

export type ProfileValues = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128, "Use 128 characters or fewer"),
    confirmPassword: z.string(),
    revokeOtherSessions: z.boolean(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "The passwords don't match",
    path: ["confirmPassword"],
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your password"),
});

export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;
