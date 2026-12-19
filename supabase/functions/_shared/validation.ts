import { z } from "npm:zod@3.23.8";

// NOTE: mirrors packages/shared/src/auth/schemas.ts. Edge Functions cannot import outside
// supabase/functions when bundled, so the rules are duplicated here. Keep them in sync.
const name = z.string().trim().min(1).max(120);
const phone = z.string().trim().max(30).optional().nullable();
export const rollNumber = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9/-]{0,29}$/).transform((v) => v.toUpperCase());

export const studentLoginSchema = z.object({ roll_number: rollNumber, password: z.string().min(1).max(128) });
export const changePasswordSchema = z.object({ current_password: z.string().min(1).max(128), new_password: z.string().max(128) });
export const uuid = z.string().uuid();

export const createUserSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("teacher"), full_name: name, email: z.string().trim().toLowerCase().email().max(254),
    phone, employee_number: z.string().trim().min(1).max(30), qualification: z.string().trim().max(200).optional().nullable(),
  }),
  z.object({
    role: z.literal("student"), full_name: name, roll_number: rollNumber, phone,
    admission_number: z.string().trim().min(1).max(30).optional().nullable(),
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  }),
]);
export const setActiveSchema = z.object({ user_id: uuid, active: z.boolean() });
export const updateTeacherSchema = z.object({
  user_id: uuid,
  full_name: name,
  email: z.string().trim().toLowerCase().email().max(254),
  phone,
  employee_number: z.string().trim().min(1).max(30),
  qualification: z.string().trim().max(200).optional().nullable(),
});
export const resetPasswordSchema = z.object({ user_id: uuid });
export const bootstrapSchema = z.object({
  full_name: name, email: z.string().trim().toLowerCase().email().max(254), password: z.string().max(128),
});
