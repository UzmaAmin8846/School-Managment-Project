import { FunctionsHttpError, type AuthChangeEvent, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { AuthError, type AppRole, type AuthUser } from "./types";

export interface AuthServiceOptions {
  supabase: SupabaseClient;
  /** Roles allowed to use THIS app (e.g. web: ['admin'], mobile: ['teacher','student']). */
  allowedRoles: readonly AppRole[];
  /** URL the password-reset email link should open (must be in Supabase redirect allow-list). */
  passwordResetRedirectTo?: string;
}

interface StateRow {
  user_id: string; role: AppRole; full_name: string; email: string | null;
  is_active: boolean; must_change_password: boolean; roll_number: string | null;
}

async function fnErrorStatus(error: unknown): Promise<{ status: number; code?: string }> {
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    let code: string | undefined;
    try { code = (await res.clone().json())?.code; } catch { /* ignore */ }
    return { status: res.status, code };
  }
  return { status: 0 };
}

export function createAuthService({ supabase, allowedRoles, passwordResetRedirectTo }: AuthServiceOptions) {
  /** Server-verified role / active flag / forced-change flag (RLS-protected RPC). */
  async function loadAuthUser(): Promise<AuthUser> {
    const { data, error } = await supabase.rpc("get_my_auth_state");
    if (error) throw new AuthError(error.message?.toLowerCase().includes("fetch") ? "network" : "unknown");
    const row = (data as StateRow[] | null)?.[0];
    if (!row) throw new AuthError("role_not_allowed");
    if (!row.is_active) throw new AuthError("account_inactive");
    if (!allowedRoles.includes(row.role)) throw new AuthError("role_not_allowed");
    return {
      id: row.user_id, role: row.role, fullName: row.full_name, email: row.email,
      rollNumber: row.roll_number, mustChangePassword: row.must_change_password,
    };
  }

  async function finalize(expected: readonly AppRole[]): Promise<AuthUser> {
    try {
      const user = await loadAuthUser();
      if (!expected.includes(user.role)) throw new AuthError("invalid_credentials");
      return user;
    } catch (e) {
      await supabase.auth.signOut({ scope: "local" });
      throw e;
    }
  }

  return {
    allowedRoles,
    getSession: async (): Promise<Session | null> => (await supabase.auth.getSession()).data.session,
    onAuthStateChange: (cb: (event: AuthChangeEvent, session: Session | null) => void) => {
      const { data } = supabase.auth.onAuthStateChange(async (event, session) => { cb(event, session); });
      return () => data.subscription.unsubscribe();
    },
    loadAuthUser,

    /** Admin / Teacher login. */
    async signInWithEmail(email: string, password: string): Promise<AuthUser> {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (error) {
        if (error.status === 429) throw new AuthError("rate_limited");
        if (error.code === "user_banned") throw new AuthError("account_inactive");
        if (error.status === 0 || /fetch/i.test(error.message)) throw new AuthError("network");
        throw new AuthError("invalid_credentials");
      }
      return finalize(["admin", "teacher"]);
    },

    /** Student login via the server-side Edge Function. Parents use the same credentials. */
    async signInWithRollNumber(rollNumber: string, password: string): Promise<AuthUser> {
      const { data, error } = await supabase.functions.invoke("student-login", {
        body: { roll_number: rollNumber.trim(), password },
      });
      if (error) {
        const { status } = await fnErrorStatus(error);
        if (status === 429) throw new AuthError("rate_limited");
        if (status === 0) throw new AuthError("network");
        throw new AuthError("invalid_credentials"); // generic: never reveal why
      }
      const s = data?.session;
      if (!s?.access_token || !s?.refresh_token) throw new AuthError("invalid_credentials");
      const { error: setErr } = await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
      if (setErr) throw new AuthError("invalid_credentials");
      try { return await finalize(["student"]); }
      catch (e) {
        // inactive students must look like a normal bad login (no enumeration)
        if (e instanceof AuthError && e.code === "account_inactive") throw new AuthError("invalid_credentials");
        throw e;
      }
    },

    async signOut(): Promise<void> { await supabase.auth.signOut({ scope: "local" }); },

    /** First-login / voluntary change. Verified server-side (current password required). */
    async changePassword(currentPassword: string, newPassword: string): Promise<void> {
      const { error } = await supabase.functions.invoke("change-password", {
        body: { current_password: currentPassword, new_password: newPassword },
      });
      if (!error) return;
      const { status, code } = await fnErrorStatus(error);
      if (status === 429) throw new AuthError("rate_limited");
      if (code === "wrong_current_password") throw new AuthError("wrong_current_password");
      if (code === "weak_password") throw new AuthError("weak_password");
      throw new AuthError(status === 0 ? "network" : "unknown");
    },

    /** Staff only. Always resolves the same way so emails cannot be enumerated. */
    async requestPasswordReset(email: string): Promise<void> {
      try {
        await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: passwordResetRedirectTo });
      } catch { /* swallow: generic response */ }
    },

    /** Called from the reset page with a recovery session. */
    async updatePasswordAfterRecovery(newPassword: string): Promise<void> {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new AuthError(error.code === "weak_password" ? "weak_password" : "unknown");
      await supabase.auth.signOut({ scope: "global" });
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
