import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const url = () => Deno.env.get("SUPABASE_URL")!;
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are injected automatically
// into deployed Edge Functions. The service-role key NEVER leaves the server.
export function adminClient(): SupabaseClient {
  return createClient(url(), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
// Used only to verify a password; the session it returns is not persisted.
export function anonClient(): SupabaseClient {
  return createClient(url(), Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
