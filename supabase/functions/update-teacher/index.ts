// POST { user_id, full_name, email, phone, employee_number, qualification } (Admin only).
import { adminClient } from "../_shared/clients.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { updateTeacherSchema } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const admin = adminClient();
    const caller = await requireAdmin(req, admin);
    const parsed = updateTeacherSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid input");
    const b = parsed.data;

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id,full_name,email,phone")
      .eq("id", b.user_id)
      .maybeSingle();
    if (targetError) throw new Error("Could not load teacher");
    if (!target) throw new HttpError(404, "Teacher not found");

    const { data: role } = await admin.from("user_roles").select("role").eq("user_id", b.user_id).maybeSingle();
    if (!role || role.role !== "teacher") throw new HttpError(404, "Teacher not found");

    const oldEmail = target.email as string | null;
    if (oldEmail !== b.email) {
      const { error: authError } = await admin.auth.admin.updateUserById(b.user_id, { email: b.email, email_confirm: true });
      if (authError) throw new HttpError(authError.status === 422 ? 409 : 500, authError.status === 422
        ? "An account with this email already exists."
        : "Could not update login email");
    }

    const { error: profileError } = await admin.from("profiles").update({
      full_name: b.full_name,
      email: b.email,
      phone: b.phone ?? null,
    }).eq("id", b.user_id);
    if (profileError) {
      if (oldEmail && oldEmail !== b.email) await admin.auth.admin.updateUserById(b.user_id, { email: oldEmail, email_confirm: true });
      throw new HttpError(profileError.code === "23505" ? 409 : 500,
        profileError.code === "23505" ? "An account with this email already exists." : "Could not update teacher profile");
    }

    const { error: teacherError } = await admin.from("teachers").update({
      employee_number: b.employee_number,
      qualification: b.qualification ?? null,
    }).eq("user_id", b.user_id);
    if (teacherError) {
      await admin.from("profiles").update({ full_name: target.full_name, email: oldEmail, phone: target.phone }).eq("id", b.user_id);
      if (oldEmail && oldEmail !== b.email) await admin.auth.admin.updateUserById(b.user_id, { email: oldEmail, email_confirm: true });
      throw new HttpError(teacherError.code === "23505" ? 409 : 500,
        teacherError.code === "23505" ? "This employee number already exists." : "Could not update teacher record");
    }

    await admin.rpc("write_audit_log", {
      p_actor: caller.userId,
      p_action: "account.update",
      p_entity_type: "teacher",
      p_entity_id: b.user_id,
      p_metadata: { employee_number: b.employee_number },
    });
    return json({ ok: true }, 200, req);
  } catch (e) { return handleError(e, req); }
});
