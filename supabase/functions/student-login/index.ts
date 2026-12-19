// POST { roll_number, password } -> { session } | generic 401 | 429
// Public endpoint (verify_jwt = false). Never reveals whether a Roll Number exists.
import { adminClient, anonClient } from "../_shared/clients.ts";
import { clientIp, handleError, json, preflight, readJson } from "../_shared/http.ts";
import { beginAttempt, clearFailures, keys } from "../_shared/ratelimit.ts";
import { studentLoginSchema } from "../_shared/validation.ts";

const GENERIC = { error: "Invalid Roll Number or password." };

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const parsed = studentLoginSchema.safeParse(await readJson(req));
    if (!parsed.success) return json(GENERIC, 401, req);
    const { roll_number, password } = parsed.data;

    const admin = adminClient();
    const k = await keys(clientIp(req), roll_number);
    if (!(await beginAttempt(admin, k))) {
      return json({ error: "Too many attempts. Please try again later." }, 429, req, { "Retry-After": "900" });
    }

    // Resolve the internal login alias. Unknown / inactive / wrong-role all follow the SAME path below.
    let alias: string | null = null;
    const { data: stu } = await admin.from("students").select("user_id").eq("roll_number", roll_number).maybeSingle();
    if (stu) {
      const { data: prof } = await admin.from("profiles").select("email,is_active").eq("id", stu.user_id).maybeSingle();
      const { data: role } = await admin.from("user_roles").select("role").eq("user_id", stu.user_id).maybeSingle();
      if (prof?.is_active && prof.email && role?.role === "student") alias = prof.email;
    }

    // Always perform one password check so timing does not reveal whether the roll number exists.
    const auth = anonClient();
    const { data, error } = await auth.auth.signInWithPassword({
      email: alias ?? `no-such-user-${crypto.randomUUID()}@invalid.example`,
      password: alias ? password : crypto.randomUUID(),
    });
    if (!alias || error || !data.session) return json(GENERIC, 401, req);

    await clearFailures(admin, k);
    const s = data.session;
    return json({ session: {
      access_token: s.access_token, refresh_token: s.refresh_token,
      expires_in: s.expires_in, expires_at: s.expires_at, token_type: s.token_type,
    } }, 200, req);
  } catch (e) { return handleError(e, req); }
});
