// POST { current_password, new_password } with the user's own JWT.
// Verifies the current password server-side, enforces policy, clears must_change_password,
// and revokes every OTHER session of the user.
import { adminClient, anonClient } from "../_shared/clients.ts";
import { requireCaller } from "../_shared/auth.ts";
import { clientIp, handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { passwordPolicyError } from "../_shared/password.ts";
import { beginAttempt, keys } from "../_shared/ratelimit.ts";
import { changePasswordSchema } from "../_shared/validation.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const admin = adminClient();
    const caller = await requireCaller(req, admin);
    const body = changePasswordSchema.safeParse(await readJson(req));
    if (!body.success) throw new HttpError(400, "Invalid request", "invalid_request");
    const { current_password, new_password } = body.data;

    const k = await keys(clientIp(req), "chg:" + caller.userId);
    if (!(await beginAttempt(admin, k))) throw new HttpError(429, "Too many attempts. Try again later.", "rate_limited");

    const policy = passwordPolicyError(new_password);
    if (policy) throw new HttpError(400, policy, "weak_password");
    if (new_password === current_password) throw new HttpError(400, "New password must be different.", "weak_password");

    const { data: u } = await admin.auth.admin.getUserById(caller.userId);
    const email = u.user?.email;
    if (!email) throw new HttpError(400, "Invalid request", "invalid_request");
    const { error: verifyErr } = await anonClient().auth.signInWithPassword({ email, password: current_password });
    if (verifyErr) throw new HttpError(400, "Current password is incorrect.", "wrong_current_password");

    const { error: updErr } = await admin.auth.admin.updateUserById(caller.userId, { password: new_password });
    if (updErr) throw new HttpError(400, "Could not update password.", "weak_password");

    await admin.from("profiles").update({ must_change_password: false }).eq("id", caller.userId);
    await admin.rpc("revoke_user_sessions", { p_user_id: caller.userId, p_keep_session: caller.sessionId });
    await admin.rpc("write_audit_log", { p_actor: caller.userId, p_action: "password.change",
      p_entity_type: "profile", p_entity_id: caller.userId, p_metadata: {} });
    return json({ ok: true }, 200, req);
  } catch (e) { return handleError(e, req); }
});
