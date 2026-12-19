import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

export interface Caller { userId: string; role: "admin" | "teacher" | "student"; sessionId: string | null; }

function bearer(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) throw new HttpError(401, "Not authenticated");
  return m[1];
}

function sessionIdFromJwt(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.session_id === "string" ? payload.session_id : null;
  } catch { return null; }
}

// Verifies the JWT with Auth server, then checks role + is_active in the DB (never from the token).
export async function requireCaller(req: Request, admin: SupabaseClient): Promise<Caller> {
  const token = bearer(req);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Not authenticated");
  const { data: prof, error: profError } = await admin.from("profiles").select("is_active").eq("id", data.user.id).maybeSingle();
  if (profError) {
    const detail = [profError.code, profError.message].filter(Boolean).join(": ");
    throw new HttpError(403, `Forbidden: profile lookup failed${detail ? ` (${detail})` : ""}`);
  }
  if (!prof) throw new HttpError(403, "Forbidden: profile missing");
  if (!prof.is_active) throw new HttpError(403, "Forbidden: account inactive");
  const { data: role, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle();
  if (roleError) throw new HttpError(403, "Forbidden: role lookup failed");
  if (!role) throw new HttpError(403, "Forbidden: role missing");
  return { userId: data.user.id, role: role.role, sessionId: sessionIdFromJwt(token) };
}

export async function requireAdmin(req: Request, admin: SupabaseClient): Promise<Caller> {
  const caller = await requireCaller(req, admin);
  if (caller.role !== "admin") throw new HttpError(403, `Forbidden: role is ${caller.role}`);
  return caller;
}
