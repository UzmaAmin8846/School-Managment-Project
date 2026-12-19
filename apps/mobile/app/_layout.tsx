import { useEffect } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth, type AppRole } from "@school/shared";
import { authService } from "../src/lib/auth";

const homeFor = (role: AppRole) => (role === "teacher" ? "/(teacher)" : "/(student)");

function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, user, refresh } = useAuth();
  const segments = useSegments() as string[];
  const router = useRouter();

  // Re-verify role / active flag whenever the app returns to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void refresh(); });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    if (status === "loading") return;
    const top = segments[0];
    const inAuth = top === "(auth)";
    if (inAuth && segments[1] === "reset-password") return; // recovery deep link must stay reachable
    if (status === "unauthenticated" || !user) { if (!inAuth) router.replace("/(auth)/login" as never); return; }
    if (user.mustChangePassword) { if (top !== "change-password") router.replace("/change-password" as never); return; }
    const home = homeFor(user.role);
    const wrongGroup = typeof top === "string" && top.startsWith("(") && top !== `(${user.role})`;
    if (inAuth || top === undefined || wrongGroup) router.replace(home as never);
  }, [status, user, segments, router]);

  if (status === "loading") return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator /></View>;
  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <AuthProvider service={authService}>
      <StatusBar style="auto" />
      <AuthGate><Slot /></AuthGate>
    </AuthProvider>
  );
}
