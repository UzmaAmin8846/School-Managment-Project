// LIVE end-to-end auth test. Run ONLY against a dev/staging Supabase project (it creates test users).
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/e2e-auth.mjs
// SUPABASE_SERVICE_ROLE_KEY is used ONLY for cleanup here, on your machine. Never commit or ship it.
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL: URL, SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
for (const [k, v] of Object.entries({ URL, ANON, SERVICE, ADMIN_EMAIL, ADMIN_PASSWORD })) if (!v) { console.error("Missing env: " + k); process.exit(2); }

const mk = (key = ANON) => createClient(URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const fn = async (name, body, token = ANON) => {
  const r = await fetch(`${URL}/functions/v1/${name}`, { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: ANON }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch { /* empty */ } return { status: r.status, body: j };
};
const results = []; const created = [];
const check = (name, ok, extra = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); };
const run = Date.now().toString(36).toUpperCase();
const roll = `E2E-${run}`, tEmail = `e2e-teacher-${run.toLowerCase()}@example.com`;
const NEW_PW = "BrandNewPassw0rd!";

try {
  // Admin login
  const admin = mk(); const a = await admin.auth.signInWithPassword({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin email login", !a.error, a.error?.message); const adminTok = a.data.session.access_token;
  const bad = await mk().auth.signInWithPassword({ email: ADMIN_EMAIL, password: "wrong-Password1" });
  check("invalid admin password rejected", !!bad.error);

  // Admin creates teacher + student
  const t = await fn("create-user", { role: "teacher", full_name: "E2E Teacher", email: tEmail, employee_number: `EMP-${run}` }, adminTok);
  check("admin creates teacher (201 + temp password)", t.status === 201 && !!t.body?.temporary_password, JSON.stringify(t.body)); created.push(t.body?.user_id);
  const s = await fn("create-user", { role: "student", full_name: "E2E Student", roll_number: roll }, adminTok);
  check("admin creates student (201 + temp password)", s.status === 201 && !!s.body?.temporary_password, JSON.stringify(s.body)); created.push(s.body?.user_id);
  const dup = await fn("create-user", { role: "student", full_name: "Dup", roll_number: roll }, adminTok);
  check("duplicate roll number rejected (409)", dup.status === 409);

  // Student login: generic errors, no enumeration
  const wrongPw = await fn("student-login", { roll_number: roll, password: "Wrong-Password1" });
  const noUser = await fn("student-login", { roll_number: "NOPE-" + run, password: "Wrong-Password1" });
  check("wrong password -> 401", wrongPw.status === 401);
  check("unknown roll -> identical 401 body (no enumeration)", noUser.status === 401 && JSON.stringify(noUser.body) === JSON.stringify(wrongPw.body));
  const ok = await fn("student-login", { roll_number: roll, password: s.body.temporary_password });
  check("student login with temp password -> session", ok.status === 200 && !!ok.body?.session?.access_token);
  const stu = mk(); await stu.auth.setSession({ access_token: ok.body.session.access_token, refresh_token: ok.body.session.refresh_token });
  const st1 = (await stu.rpc("get_my_auth_state")).data?.[0];
  check("student role verified + must_change_password=true", st1?.role === "student" && st1?.must_change_password === true && st1?.email === null);

  // Authorization
  check("student cannot create users (403)", (await fn("create-user", { role: "student", full_name: "X", roll_number: "X1" }, ok.body.session.access_token)).status === 403);
  check("unauthenticated create-user (401)", (await fn("create-user", { role: "student", full_name: "X", roll_number: "X2" })).status === 401);
  const esc = await stu.from("user_roles").update({ role: "admin" }).eq("user_id", st1.user_id);
  check("student cannot escalate role via API", !!esc.error || (await stu.rpc("get_my_auth_state")).data?.[0]?.role === "student");
  const selfAct = await stu.from("profiles").update({ must_change_password: false }).eq("id", st1.user_id);
  check("student cannot clear must_change_password directly", !!selfAct.error);

  // First-login change
  check("change-password rejects wrong current", (await fn("change-password", { current_password: "Nope-Nope123", new_password: NEW_PW }, ok.body.session.access_token)).body?.code === "wrong_current_password");
  check("change-password rejects weak new", (await fn("change-password", { current_password: s.body.temporary_password, new_password: "weak" }, ok.body.session.access_token)).status === 400);
  check("change-password succeeds", (await fn("change-password", { current_password: s.body.temporary_password, new_password: NEW_PW }, ok.body.session.access_token)).status === 200);
  check("must_change_password cleared", (await stu.rpc("get_my_auth_state")).data?.[0]?.must_change_password === false);
  check("old temp password no longer works", (await fn("student-login", { roll_number: roll, password: s.body.temporary_password })).status === 401);
  const relog = await fn("student-login", { roll_number: roll, password: NEW_PW });
  check("login with new password works", relog.status === 200);

  // Teacher
  const tch = mk(); const tl = await tch.auth.signInWithPassword({ email: tEmail, password: t.body.temporary_password });
  check("teacher email login", !tl.error, tl.error?.message);
  check("teacher cannot create users (403)", (await fn("create-user", { role: "student", full_name: "X", roll_number: "X3" }, tl.data.session.access_token)).status === 403);
  check("teacher cannot deactivate accounts (403)", (await fn("set-account-active", { user_id: s.body.user_id, active: false }, tl.data.session.access_token)).status === 403);
  const sid = (await tch.rpc("get_my_auth_state")).data?.[0]?.user_id;
  check("teacher cannot read student rows (Phase-1 RLS)", ((await tch.from("students").select("id")).data ?? []).length === 0);

  // Password reset (admin) + deactivation
  const rp = await fn("reset-user-password", { user_id: s.body.user_id }, adminTok);
  check("admin resets student password", rp.status === 200 && !!rp.body?.temporary_password);
  check("old password rejected after admin reset", (await fn("student-login", { roll_number: roll, password: NEW_PW })).status === 401);
  const deact = await fn("set-account-active", { user_id: s.body.user_id, active: false }, adminTok);
  check("admin deactivates student", deact.status === 200);
  const inactive = await fn("student-login", { roll_number: roll, password: rp.body.temporary_password });
  check("inactive student gets the SAME generic 401", inactive.status === 401 && JSON.stringify(inactive.body) === JSON.stringify(wrongPw.body));
  const dt = await fn("set-account-active", { user_id: t.body.user_id, active: false }, adminTok);
  const tIn = await mk().auth.signInWithPassword({ email: tEmail, password: t.body.temporary_password });
  check("inactive teacher cannot sign in", dt.status === 200 && !!tIn.error);
  const tRefresh = await tch.auth.refreshSession();
  check("deactivated teacher's refresh token rejected (session expiry)", !!tRefresh.error);
  check("admin reactivates student", (await fn("set-account-active", { user_id: s.body.user_id, active: true }, adminTok)).status === 200);

  // Rate limiting
  let last = 0; for (let i = 0; i < 7; i++) last = (await fn("student-login", { roll_number: roll, password: "Wrong-Password1" })).status;
  check("brute force -> 429", last === 429);

  // Bootstrap must be closed
  check("bootstrap-admin refuses without secret", [403, 404].includes((await fn("bootstrap-admin", { full_name: "x", email: "x@example.com", password: "Passw0rdPassw0rd" })).status));

  // Logout
  await stu.auth.signOut(); check("logout clears session", (await stu.auth.getSession()).data.session === null);
} catch (e) { console.error("Test run aborted:", e); results.push({ name: "run completed", ok: false }); }
finally {
  const svc = mk(SERVICE);
  for (const id of created.filter(Boolean)) await svc.auth.admin.deleteUser(id);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed, ${failed} failed. Test users cleaned up.`);
  process.exit(failed ? 1 : 0);
}
