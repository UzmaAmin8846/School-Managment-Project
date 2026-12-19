import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

async function hmac(value: string): Promise<string> {
  const pepper = Deno.env.get("RATE_LIMIT_PEPPER");
  if (!pepper) throw new Error("RATE_LIMIT_PEPPER not configured");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface AttemptKeys { ip: string; id: string; }
export async function keys(ip: string, identifier: string): Promise<AttemptKeys> {
  return { ip: await hmac("ip:" + ip), id: await hmac("id:" + identifier) };
}
/** Records the attempt FIRST (so parallel guesses are counted) and returns false when locked out. */
export async function beginAttempt(admin: SupabaseClient, k: AttemptKeys): Promise<boolean> {
  const { data, error } = await admin.rpc("begin_login_attempt", { p_ip_hash: k.ip, p_id_hash: k.id });
  if (error) throw new Error("rate limiter unavailable"); // fail closed
  return data === true;
}
export async function clearFailures(admin: SupabaseClient, k: AttemptKeys): Promise<void> {
  await admin.rpc("clear_login_failures", { p_ip_hash: k.ip, p_id_hash: k.id });
}
