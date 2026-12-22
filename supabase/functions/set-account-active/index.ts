// POST { user_id, active } (Admin only). Teacher/Student accounts only.
// Deactivation = profile flag (RLS blocks data access immediately) + Auth ban (blocks token refresh/login)
// + all sessions deleted.
import { adminClient } from "../_shared/clients.ts";
import { requireAdmin } from "../_shared/auth.ts";
import { handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { setActiveSchema } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const admin = adminClient();
    const caller = await requireAdmin(req, admin);
    const p = setActiveSchema.safeParse(await readJson(req));
    if (!p.success) throw new HttpError(400, "Invalid input");
    const { user_id, active } = p.data;
    if (user_id === caller.userId) throw new HttpError(400, "You cannot change your own status.");

    const { data: target, error: targetError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user_id)
      .maybeSingle();
    if (targetError) throw new HttpError(500, "Could not verify the target account.");
    if (!target) throw new HttpError(404, "User not found.");
    if (target.role === "admin") throw new HttpError(403, "Admin accounts cannot be changed here.");

    const { error: e1 } = await admin.from("profiles").update({ is_active: active }).eq("id", user_id);
    if (e1) throw new HttpError(500, "Could not update the account status.");
    const { error: e2 } = await admin.auth.admin.updateUserById(user_id, { ban_duration: active ? "none" : "876000h" });
    if (e2) {
      await admin.from("profiles").update({ is_active: !active }).eq("id", user_id); // revert
      throw new HttpError(500, "Could not update the login restriction.");
    }
    if (!active) {
      const { error: revokeError } = await admin.rpc("revoke_user_sessions", { p_user_id: user_id });
      if (revokeError) console.error("Session revocation failed:", revokeError.message);
    }
    const { error: auditError } = await admin.rpc("write_audit_log", {
      p_actor: caller.userId,
      p_action: active ? "account.activate" : "account.deactivate",
      p_entity_type: "profile",
      p_entity_id: user_id,
      p_metadata: {},
    });
    if (auditError) console.error("Audit log failed:", auditError.message);
    return json({ ok: true, active }, 200, req);
  } catch (e) { return handleError(e, req); }
});
