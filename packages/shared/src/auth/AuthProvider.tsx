import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AuthService } from "./authService";
import { AuthError, type AuthStatus, type AuthUser } from "./types";

interface State { status: AuthStatus; user: AuthUser | null; notice: string | null; }

export interface AuthContextValue extends State {
  signInWithEmail(email: string, password: string): Promise<AuthUser>;
  signInWithRollNumber(rollNumber: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  changePassword(current: string, next: string): Promise<AuthUser | null>;
  requestPasswordReset(email: string): Promise<void>;
  completeRecovery(newPassword: string): Promise<void>;
  /** Re-checks the session and the server-side role/active flags. Call on app focus. */
  refresh(): Promise<void>;
  clearNotice(): void;
}

const Ctx = createContext<AuthContextValue | null>(null);
const EXPIRED = "Your session has expired. Please sign in again.";

export function AuthProvider(props: { service: AuthService; children: ReactNode; revalidateIntervalMs?: number }) {
  const { service, children, revalidateIntervalMs = 5 * 60_000 } = props;
  const [state, setState] = useState<State>({ status: "loading", user: null, notice: null });
  const manualSignOut = useRef(false);
  const inflight = useRef<Promise<void> | null>(null);

  const refresh = useCallback((): Promise<void> => {
    if (inflight.current) return inflight.current;
    const p = (async () => {
      try {
        const session = await service.getSession();
        if (!session) { setState((s) => ({ status: "unauthenticated", user: null, notice: s.notice })); return; }
        const user = await service.loadAuthUser();
        setState({ status: "authenticated", user, notice: null });
      } catch (e) {
        if (e instanceof AuthError && (e.code === "account_inactive" || e.code === "role_not_allowed")) {
          manualSignOut.current = true;
          await service.signOut();
          setState({ status: "unauthenticated", user: null, notice: e.message });
        } else {
          // transient (network): keep current state; if we never had a user, fall back to signed-out
          setState((s) => (s.user ? s : { status: "unauthenticated", user: null, notice: "Could not reach the server." }));
        }
      } finally { inflight.current = null; }
    })();
    inflight.current = p;
    return p;
  }, [service]);

  useEffect(() => {
    // Never await Supabase calls inside the callback (deadlock risk) -> defer with setTimeout.
    const unsubscribe = service.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        const manual = manualSignOut.current; manualSignOut.current = false;
        setState((s) => ({ status: "unauthenticated", user: null, notice: s.status === "authenticated" && !manual ? EXPIRED : s.notice }));
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") {
        setTimeout(() => { void refresh(); }, 0);
      }
    });
    void refresh();
    return unsubscribe;
  }, [service, refresh]);

  useEffect(() => {
    if (state.status !== "authenticated") return;
    const id = setInterval(() => { void refresh(); }, revalidateIntervalMs);
    return () => clearInterval(id);
  }, [state.status, refresh, revalidateIntervalMs]);

  const value = useMemo<AuthContextValue>(() => ({
    ...state,
    async signInWithEmail(email, password) {
      const user = await service.signInWithEmail(email, password);
      setState({ status: "authenticated", user, notice: null }); return user;
    },
    async signInWithRollNumber(roll, password) {
      const user = await service.signInWithRollNumber(roll, password);
      setState({ status: "authenticated", user, notice: null }); return user;
    },
    async signOut() {
      manualSignOut.current = true;
      await service.signOut();
      setState({ status: "unauthenticated", user: null, notice: null });
    },
    async changePassword(current, next) {
      await service.changePassword(current, next);
      const user = await service.loadAuthUser();
      setState({ status: "authenticated", user, notice: null });
      return user;
    },
    requestPasswordReset: (email) => service.requestPasswordReset(email),
    async completeRecovery(newPassword) {
      manualSignOut.current = true;
      await service.updatePasswordAfterRecovery(newPassword);
      setState({ status: "unauthenticated", user: null, notice: "Password updated. Please sign in." });
    },
    refresh,
    clearNotice: () => setState((s) => ({ ...s, notice: null })),
  }), [state, service, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
