import "react-native-get-random-values";
import { AppState } from "react-native";
import * as Linking from "expo-linking";
import { createClient } from "@supabase/supabase-js";
import { createAuthService } from "@school/shared";
import { LargeSecureStore } from "./secureStorage";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anon) throw new Error("Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY (see .env.example)");

export const supabase = createClient(url, anon, {
  auth: { storage: new LargeSecureStore(), autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: "pkce" },
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener("change", (s) => {
  if (s === "active") supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh();
});

// Teachers and Students use the mobile apps. (Add "admin" here only if you want admins on mobile.)
export const authService = createAuthService({
  supabase,
  allowedRoles: ["teacher", "student"],
  passwordResetRedirectTo: Linking.createURL("reset-password"),
});

/** Turns the deep link from the reset email into a recovery session (PKCE ?code= or implicit #tokens). */
export async function establishRecoverySession(link: string): Promise<boolean> {
  const u = new URL(link);
  const code = u.searchParams.get("code");
  if (code) { const { error } = await supabase.auth.exchangeCodeForSession(code); return !error; }
  const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
  const access_token = hash.get("access_token"), refresh_token = hash.get("refresh_token");
  if (access_token && refresh_token) { const { error } = await supabase.auth.setSession({ access_token, refresh_token }); return !error; }
  return false;
}
