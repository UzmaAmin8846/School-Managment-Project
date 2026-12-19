// POST { full_name, email, password } with header x-bootstrap-secret.
// Creates the FIRST admin only. Refuses forever once any admin exists.
// After use: delete the BOOTSTRAP_SECRET secret and (optionally) this function.
import { adminClient } from "../_shared/clients.ts";
import { handleError, HttpError, json, preflight, readJson } from "../_shared/http.ts";
import { passwordPolicyError } from "../_shared/password.ts";
import { bootstrapSchema } from "../_shared/validation.ts";

function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const secret = Deno.env.get("BOOTSTRAP_SECRET");
    if (!secret || secret.length < 32) throw new HttpError(404, "Not found"); // disabled when unset
    if (!safeEqual(req.headers.get("x-bootstrap-secret") ?? "", secret)) throw new HttpError(403, "Forbidden");

    const parsed = bootstrapSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid input");
    const b = parsed.data;
    const policy = passwordPolicyError(b.password);
    if (policy) throw new HttpError(400, policy);

    const admin = adminClient();
    const { data: existing } = await admin.from("user_roles").select("user_id").eq("role", "admin").limit(1);
    if (existing && existing.length > 0) throw new HttpError(409, "An admin already exists.");

    const { data, error } = await admin.auth.admin.createUser({ email: b.email, password: b.password, email_confirm: true });
    if (error || !data.user) throw new HttpError(409, "Could not create admin.");
    const { error: rpcErr } = await admin.rpc("admin_create_account_records", {
      p_user_id: data.user.id, p_role: "admin", p_full_name: b.full_name, p_email: b.email,
      p_phone: null, p_created_by: null, p_must_change: false,
    });
    if (rpcErr) {
      await admin.auth.admin.deleteUser(data.user.id);
      throw new HttpError(409, "An admin already exists."); // advisory-lock guarded in SQL
    }
    return json({ ok: true, user_id: data.user.id }, 201, req);
  } catch (e) { return handleError(e, req); }
});
