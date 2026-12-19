import { z } from "zod";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72; // bcrypt input limit

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `At least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `At most ${PASSWORD_MAX} characters`)
  .regex(/[a-z]/, "Include a lower-case letter")
  .regex(/[A-Z]/, "Include an upper-case letter")
  .regex(/[0-9]/, "Include a number");

export const ROLL_NUMBER_REGEX = /^[A-Za-z0-9][A-Za-z0-9/-]{0,29}$/;

export const emailLoginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});
export const studentLoginSchema = z.object({
  rollNumber: z.string().trim().min(1, "Roll Number is required").regex(ROLL_NUMBER_REGEX, "Enter a valid Roll Number"),
  password: z.string().min(1, "Password is required"),
});
export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email"),
});
export const resetPasswordSchema = z
  .object({ newPassword: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Current password is required"), newPassword: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "Must differ from the current password" });

export type EmailLoginForm = z.infer<typeof emailLoginSchema>;
export type StudentLoginForm = z.infer<typeof studentLoginSchema>;
export type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;
