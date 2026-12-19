import { createClient } from "@supabase/supabase-js";
import { createAuthService } from "@school/shared";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
if (!url || !anon) throw new Error("Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (see .env.example)");

export const supabase = createClient(url, anon, {
  auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Only Admins may use the web app. Server-side RLS/Edge Functions enforce this independently.
export const authService = createAuthService({
  supabase,
  allowedRoles: ["admin"],
  passwordResetRedirectTo: `${window.location.origin}/reset-password`,
});
