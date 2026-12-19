// POST (Admin only). Creates Auth user + profile + role + teacher/student row atomically.
// Returns the temporary password ONCE; it is never stored in plaintext anywhere.
import { adminClient } from "../_shared/clients.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { generateTempPassword } from "../_shared/password.ts";
import { createUserSchema } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const admin = adminClient();
    const caller = await requireAdmin(req, admin);
    const parsed = createUserSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid input: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
    const b = parsed.data;

    const domain = Deno.env.get("STUDENT_EMAIL_DOMAIN");
    if (b.role === "student" && !domain) throw new Error("STUDENT_EMAIL_DOMAIN not configured");
    const authEmail = b.role === "student" ? `s-${crypto.randomUUID()}@${domain}` : b.email;
    const tempPassword = generateTempPassword();

    const { data, error } = await admin.auth.admin.createUser({ email: authEmail, password: tempPassword, email_confirm: true });
    if (error || !data.user) {
      throw new HttpError(409, b.role === "teacher" ? "An account with this email already exists." : "Could not create account.");
    }
    const userId = data.user.id;

    const { error: rpcErr } = await admin.rpc("admin_create_account_records", {
      p_user_id: userId, p_role: b.role, p_full_name: b.full_name, p_email: authEmail, p_phone: b.phone ?? null,
      p_created_by: caller.userId, p_must_change: true,
      p_roll_number: b.role === "student" ? b.roll_number : null,
      p_admission_number: b.role === "student" ? b.admission_number ?? null : null,
      p_date_of_birth: b.role === "student" ? b.date_of_birth ?? null : null,
      p_employee_number: b.role === "teacher" ? b.employee_number : null,
      p_qualification: b.role === "teacher" ? b.qualification ?? null : null,
    });
    if (rpcErr) {
      await admin.auth.admin.deleteUser(userId); // roll back the Auth user; DB part was one transaction
      const dup = rpcErr.code === "23505";
      throw new HttpError(dup ? 409 : 500, dup ? "Roll number, admission number, employee number or email already exists." : "Internal error");
    }
    return json({
      user_id: userId, role: b.role,
      login_identifier: b.role === "student" ? b.roll_number : b.email,
      temporary_password: tempPassword, must_change_password: true,
    }, 201, req);
  } catch (e) { return handleError(e, req); }
});
