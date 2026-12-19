import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth, type AppRole } from "@school/shared";

export function Splash() { return <div className="center"><p>Loading…</p></div>; }

/** Client-side convenience only. The REAL enforcement is RLS + Edge Function role checks on the server. */
export function RequireAuth({ roles }: { roles: readonly AppRole[] }) {
  const { status, user } = useAuth();
  const loc = useLocation();
  if (status === "loading") return <Splash />;
  if (status === "unauthenticated" || !user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (user.mustChangePassword && loc.pathname !== "/change-password") return <Navigate to="/change-password" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  return <Outlet />;
}

/** For /login, /forgot-password: signed-in users go to their entry point. */
export function PublicOnly() {
  const { status, user } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "authenticated" && user) return <Navigate to={user.mustChangePassword ? "/change-password" : "/"} replace />;
  return <Outlet />;
}
