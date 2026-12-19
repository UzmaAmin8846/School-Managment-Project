// POST { user_id } (Admin only). Issues a new temporary password for a Teacher/Student and forces change.
// This is also the "forgot password" path for students (they have no email).
import { adminClient } from "../_shared/clients.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { generateTempPassword } from "../_shared/password.ts";
import { resetPasswordSchema } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const admin = adminClient();
    const caller = await requireAdmin(req, admin);
    const p = resetPasswordSchema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(400, "Invalid input");
    const { user_id } = p.data;

    const { data: target } = await admin.from("user_roles").select("role").eq("user_id", user_id).maybeSingle();
    if (!target) throw new HttpError(404, "User not found.");
    if (target.role === "admin") throw new HttpError(403, "Admin passwords cannot be reset here.");

    const tempPassword = generateTempPassword();
    const { error } = await admin.auth.admin.updateUserById(user_id, { password: tempPassword });
    if (error) throw new Error("password update failed");
    await admin.from("profiles").update({ must_change_password: true }).eq("id", user_id);
    await admin.rpc("revoke_user_sessions", { p_user_id: user_id });
    await admin.rpc("write_audit_log", { p_actor: caller.userId, p_action: "password.admin_reset",
      p_entity_type: "profile", p_entity_id: user_id, p_metadata: {} });
    return json({ user_id, temporary_password: tempPassword, must_change_password: true }, 200, req);
  } catch (e) { return handleError(e, req); }
});
