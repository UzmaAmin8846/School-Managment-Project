# Admin Dashboard — Module 1: Foundation

Approved stack and decisions applied: React + TypeScript (admin web), React Native + Expo + TypeScript (mobile, untouched), Supabase/PostgreSQL/RLS/Edge Functions; Tailwind CSS + TanStack Query added to admin web; roll/admission numbers manual and immutable; PKR; archive-not-delete; exactly three roles; no Parent account.

## 1. Overlap check against Module 0 (Phase 1 auth)
| Proposed Module 1 item | Already in Module 0? | Action |
|---|---|---|
| Admin login, guards, session, forced password change, forgot/reset | Yes, working (Admin login verified by you) | **Reused unchanged** (`LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `ChangePasswordPage`, `guards.tsx`, `lib/auth.ts`, `@school/shared`) |
| Protected layout | Only `RequireAuth` + a placeholder page | **Reused `RequireAuth`**; replaced the placeholder with `AdminLayout` |
| Audit table | Yes (`audit_logs`, written by functions) | Reused; Overview reads it |
| Roll / admission number rules | Phase 1 let Admins **edit** them | **Conflict with approved decision** -> new additive migration (below) |
| Account creation / activation / reset | Yes (Edge Functions) | Reused; used by Modules 3–4 |
| Tailwind, TanStack Query, UI kit, app shell, typed data layer | No | **New** |
| Styling | Plain `styles.css` | Replaced by Tailwind; the auth-page classes were re-created in `index.css` so **no auth page markup changed** |

## 2. What this module adds
* Tailwind + TanStack Query (`queryClient` clears on sign-out so one user's data never survives to the next).
* App shell: responsive sidebar (drawer on mobile), top bar with user menu (Change password / Sign out), skip-link, dark mode.
* Navigation config (`lib/nav.ts`): unbuilt modules appear **disabled with a "Soon" badge** — no dead pages or fake data.
* Reusable kit (`components/ui`): Button, Badge, Spinner, Loading/Empty/Error states, PageHeader/Panel, accessible Modal (focus trap, Esc, focus restore), ConfirmDialog (shows failures inside), Toast, DataTable (server-side sort/page, loading/empty/error), Pagination, SearchInput (debounced), InputField/SelectField/TextareaField, StatCard.
* Data layer: row types, `toUserMessage` error mapping, PKR/date formatting, pagination helpers, query keys.
* **Overview (basic, real data):** counts of students, teachers, inactive accounts and accounts awaiting first login, plus recent audit activity. Charts/analytics are deliberately left to Module 10.
* Migration `20260102000000_lock_student_identity_numbers.sql`: revokes API updates of `roll_number`/`admission_number`; trigger blocks changing `roll_number`, changing a set `admission_number`, or re-pointing `user_id`, for **every** role (incl. service role / SQL editor). `admission_number` may be set once from NULL. Rollback: `supabase/rollbacks/20260102000000_lock_student_identity_numbers.down.sql`.

## 3. Files
**New:** `apps/admin-web/{tailwind.config.js, postcss.config.js}`, `src/index.css`, `src/test/setup.ts`, `src/types/database.ts`, `src/lib/{errors,format,pagination,queryClient,nav,useDebouncedValue}.ts`, `src/lib/api/overview.ts`, `src/components/ui/*`, `src/components/layout/{AdminLayout,Sidebar,Topbar}.tsx`, `src/pages/{OverviewPage,NotFoundPage}.tsx`, tests (`*.test.ts(x)`), `supabase/migrations/20260102000000_*.sql`, `supabase/rollbacks/*.down.sql`, `supabase/tests/identity_lock_test.sql`.
**Changed:** `apps/admin-web/{package.json, tsconfig.json, vite.config.ts}`, `src/{App.tsx, main.tsx}`, `src/pages/Misc.tsx` (removed the placeholder), `supabase/tests/auth_rls_test.sql` (2 checks updated to the new rule).
**Delete by hand:** `apps/admin-web/src/styles.css` (superseded by `index.css`).

## 4. Install / apply
```powershell
# from the project root, after extracting the overlay zip over your project
del apps\admin-web\src\styles.css
npm install
npx supabase db push          # applies 20260102000000_lock_student_identity_numbers.sql
cd apps\admin-web ; npm run dev
```
No new environment variables.

## 5. Tests
```powershell
npm run typecheck ; npm run test:shared ; npm run test -w admin-web
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/auth_rls_test.sql
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/identity_lock_test.sql
```
(On Supabase the DB tests are safe: they roll back. They need a database where the migrations are applied; use a branch/staging DB, not production data.)

## 6. Manual test plan (needs your Supabase project)
1. Sign in as admin -> you land on **Overview** inside the new layout; sidebar shows Overview active, other items greyed "Soon".
2. Overview counts match the Table Editor (`students`, `teachers`, `profiles` with `is_active=false` / `must_change_password=true`).
3. Resize the window below 1024 px: sidebar becomes a ☰ drawer; Esc closes it.
4. User menu -> **Change password** opens the existing page; **Sign out** returns to login; signing in as another user shows no stale numbers.
5. In the SQL editor try `update students set roll_number='X' where ...` -> error "roll_number cannot be changed after admission".
6. Visit `/nonexistent` -> "Page not found" inside the layout. Visit while signed out -> login.
7. Dark mode: switch your OS theme; text stays readable.

## 7. Phase 1 items still UNVERIFIED by you (not assumed working)
Teacher account creation + login, Student account creation + Roll-Number login, forced first-login password change, deactivation, password reset emails. Modules 3 and 4 build directly on these, so please run the checklist in the Phase 1 README (or `node scripts/e2e-auth.mjs` on staging) before approving Module 3.

## 8. Known limitations
* Not run here: the UI against your live Supabase project, a real browser/visual review, mobile devices. Layout was verified by component tests and a production build only.
* Row types are hand-written until you generate Supabase types (`supabase gen types`).
* Deletion protection for students/teachers (blocking hard `DELETE`) comes with the archive columns in Modules 3–4; adding it now would break the e2e cleanup that deletes test users.
* `employee_number` immutability was not part of the approved decision, so it is unchanged.
