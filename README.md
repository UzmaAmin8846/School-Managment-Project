# School Management — Authentication (Phase 1)

Scope: authentication only (no dashboards). Roles: **admin, teacher, student**. No parent role: parents use the student's Roll Number + password and get identical access.

## What is in here
| Path | Purpose |
|---|---|
| `supabase/migrations/20260101000000_auth_foundation.sql` | Tables, helper functions, RLS, privileges, rate-limit + account-creation functions |
| `supabase/functions/_shared/*` | CORS/HTTP, clients, caller verification, temp-password generator, validation, rate limiter |
| `supabase/functions/student-login` | Roll Number login (public, rate-limited, generic errors) |
| `supabase/functions/change-password` | Server-verified password change (first login or voluntary) |
| `supabase/functions/create-user` | Admin-only creation of Teacher/Student (Auth user + profile + role + record, atomic) |
| `supabase/functions/bootstrap-admin` | One-time creation of the first Admin (secret-gated, closes itself) |
| `supabase/functions/set-account-active` | Admin-only activate/deactivate (flag + Auth ban + session revocation) |
| `supabase/functions/reset-user-password` | Admin-only temp-password reset (student "forgot password") |
| `supabase/config.auth.snippet.toml` | Auth settings + `verify_jwt` flags to merge into `supabase/config.toml` |
| `packages/shared` | Zod schemas, `createAuthService`, `AuthProvider`/`useAuth` — used by BOTH apps |
| `apps/admin-web` | React + Vite: login, forgot/reset, forced change, route guards, **placeholder** admin entry |
| `apps/mobile` | Expo Router: student/teacher login, forgot/reset, forced change, gate, **placeholder** role entries |
| `supabase/tests/*`, `packages/shared/src/auth/schemas.test.ts`, `supabase/functions/_shared/password.test.ts`, `scripts/e2e-auth.mjs` | Tests |

The `(teacher)/index.tsx`, `(student)/index.tsx` and `AdminEntryPlaceholder` files are stubs for "the existing app entry point". If your repo already has them, keep yours and just point the redirects (`homeFor` in `apps/mobile/app/_layout.tsx`, route `/` in `apps/admin-web/src/App.tsx`) at them.

## Install / run
```bash
npm install                                   # repo root (npm workspaces)
supabase login && supabase link --project-ref <ref>
supabase db push                              # applies the migration
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy student-login change-password create-user bootstrap-admin set-account-active reset-user-password --no-verify-jwt
cd apps/admin-web && cp .env.example .env && npm run dev
cd apps/mobile    && cp .env.example .env && npx expo start
```

## Teacher Management module

Deploy the Teacher Management migration and the profile-update function from a linked Supabase project:

```bash
supabase db push
supabase functions deploy update-teacher --no-verify-jwt
```

For a full deployment, also deploy `create-user` and `set-account-active`:

```bash
supabase functions deploy create-user set-account-active update-teacher --no-verify-jwt
```

Set `ALLOWED_ORIGINS` for the admin web origin (and keep `update-teacher` in the deployed CORS configuration).

### Manual testing

1. Sign in to the admin web app and open **Teachers**.
2. Add a teacher with a unique email and employee number.
3. Save the temporary password shown once after creation.
4. Confirm the teacher appears in the list and is marked **First login pending**.
5. Sign in to the mobile app as the teacher using the email and temporary password.
6. Confirm the forced password-change screen appears and complete it.
7. Return to the admin list, search by name, email, phone and employee number, and test the status and qualification filters.
8. Open the teacher profile, edit its details and verify the changes and audit entry.
9. Deactivate the account, confirm the teacher is signed out and cannot sign in, then reactivate it.
10. Verify Overview teacher and inactive-account counts update after activation/deactivation.

## Environment variables
| Name | Where | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `apps/admin-web/.env` | No (public anon/publishable key) |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `apps/mobile/.env` | No (bundled into app) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected into Edge Functions | **Service-role key: server only** |
| `ALLOWED_ORIGINS` | Edge Function secret | No |
| `RATE_LIMIT_PEPPER` | Edge Function secret | **Yes** |
| `STUDENT_EMAIL_DOMAIN` | Edge Function secret | No (see note below) |
| `BOOTSTRAP_SECRET` | Edge Function secret (remove after use) | **Yes** |
| `SUPABASE_SERVICE_ROLE_KEY` (+ `ADMIN_*`) | Your shell only, for `scripts/e2e-auth.mjs` cleanup | **Yes — never commit** |

## Manual setup you must do (cannot be done from code)
1. **Disable public sign-ups** (Dashboard → Authentication → Providers → Email → *Allow new users to sign up* OFF). Without this anyone with the anon key can self-register. `config.auth.snippet.toml` does this locally.
2. Password rules: min length 10, require lower/upper/digits (Auth → Providers → Email).
3. Add redirect URLs (Auth → URL Configuration): `https://<admin-host>/reset-password` and `frontierschool://reset-password` (plus Expo dev URL while developing). Set Site URL.
4. Configure **custom SMTP** (built-in Supabase mail is heavily rate-limited and not for production).
5. Enable refresh-token rotation (default on). Keep JWT expiry at 3600 s.
6. `STUDENT_EMAIL_DOMAIN`: students log in via an internal alias `s-<uuid>@<domain>`. Use a domain you control with **no mailbox**, so nobody else can ever receive mail for it. Aliases are never shown to users and students have no email-based reset.
7. **Create the first admin once** (then remove the secret):
```bash
curl -X POST "$SUPABASE_URL/functions/v1/bootstrap-admin" \
  -H "x-bootstrap-secret: $BOOTSTRAP_SECRET" -H "Content-Type: application/json" \
  -d '{"full_name":"School Admin","email":"admin@yourschool.example","password":"<strong password>"}'
supabase secrets unset BOOTSTRAP_SECRET
```
8. Run the DB tests (below) and `scripts/e2e-auth.mjs` against a **staging** project before production.

## How each requirement is met
- **Only authorized setup creates the first Admin:** `bootstrap-admin` needs `BOOTSTRAP_SECRET` (≥32 chars, constant-time compare) and the SQL function refuses a second admin under an advisory lock. `create-user` cannot create admins at all.
- **Only Admins create Teacher/Student:** `create-user` verifies the JWT with Auth, then reads role + `is_active` from the DB (never from token/metadata). All writes happen with the service role inside Edge Functions; clients have **no INSERT/DELETE** grants and no access to `user_roles` writes.
- **Atomic account creation:** Auth user created → one SQL transaction inserts profile + role + teacher/student row + audit entry → Auth user deleted if the transaction fails.
- **Temp passwords:** CSPRNG, 14 chars, no ambiguous characters, returned once, never stored; `must_change_password=true` forces the change screen on web and mobile; gate redirects until cleared.
- **Roll Number login:** server-side only. Unknown, inactive, wrong-role and wrong-password all return the identical `401 "Invalid Roll Number or password."`; a dummy password check equalises timing. Rate limit (HMAC-hashed keys, recorded *before* verifying): 5 tries per IP+roll, 15 per roll, 30 per IP per 15 min, fail-closed; `429` for locked. Roll numbers are `^[A-Z0-9][A-Z0-9/-]{0,29}$`.
- **Privilege escalation:** role lives only in `user_roles` (no client writes); column-level grants stop users editing `is_active`, `must_change_password`, `email`; RLS on every table; `SECURITY DEFINER` helpers pin `search_path`; service-only functions are revoked from `anon/authenticated`.
- **Inactive accounts:** `is_active=false` + Auth ban + all sessions deleted. RLS helpers check `is_active`, so access ends immediately even while an access token (≤1 h) is still unexpired. Clients re-verify every 5 min and on app focus.
- **Sessions:** web `localStorage` (PKCE), mobile AES-encrypted session with key in Keychain/Keystore; auto-refresh; `SIGNED_OUT` shows "session expired"; password change revokes all *other* sessions.
- **Forgot password:** Admin/Teacher via email link (generic response, PKCE). Students have no email: the Admin resets via `reset-user-password`.
- **Parents:** no account type; they use the student's credentials.

## Test results
### Actually run in the build sandbox
| Test | Result |
|---|---|
| Migration applied on PostgreSQL 16 (with Supabase auth/role stub) | ✅ applied cleanly |
| `supabase/tests/auth_rls_test.sql` — 36 checks: student/teacher/admin visibility, privilege-escalation attempts (role, is_active, must_change, email, roll number), anon lockout, service-only function lockout, inactive-user access, rate-limit thresholds, session revocation, constraints, single-admin rule | ✅ 36/36 pass |
| `packages/shared` unit tests (password policy, roll-number/email/change/reset schemas) | ✅ 11/11 pass |
| TypeScript typecheck: `packages/shared`, `apps/admin-web`, `apps/mobile` | ✅ no errors |
| `vite build` of admin web | ✅ builds |
| `deno check` of all 6 Edge Functions | ✅ no type errors |
| `deno test` temp-password generator + policy (2,000 samples) | ✅ pass |

### Recommended but NOT run (needs your Supabase project / device)
Edge Functions executing against real GoTrue; real Admin/Teacher/Student sign-in; invalid-credential behaviour against live Auth; first-login change on a real session; password-reset email delivery and deep link; token refresh and session expiry timing; account deactivation against live Auth bans; CORS from the real origin; mobile app on a device/simulator (Expo, SecureStore); UI rendering of any screen. **`node scripts/e2e-auth.mjs`** covers ~35 of these API-level flows once you supply env vars (see header). Mobile UI and the reset-email flows must be tested manually.

## Known limitations / notes
- The RLS test uses a minimal stub of Supabase's `auth` schema; run it again on a real Supabase DB (`psql "$DB_URL" -f supabase/tests/auth_rls_test.sql`). `revoke_user_sessions` deletes from `auth.sessions` — confirm that works on your project's Postgres role.
- Admin/Teacher email sign-in rate limiting relies on Supabase Auth's built-in limits (tune in `[auth.rate_limit]`); only student login has the custom limiter.
- If a user resets via email while their flag is still `must_change_password`, they will be asked to change once more at next login (fail-closed by design).
- Admin accounts are intentionally not deactivatable/resettable through the API (avoids lock-out); manage via SQL/Dashboard.
- The web session is in `localStorage` (standard for SPAs); deploy with a strict CSP.
- Shared Zod rules are duplicated in `supabase/functions/_shared/validation.ts` because Edge Functions cannot import outside their folder. Keep them in sync.
- Not built, by request: dashboards, class/section features, profile editing UI, MFA.
