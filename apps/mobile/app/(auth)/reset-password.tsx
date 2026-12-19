import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import * as Linking from "expo-linking";
import { Link, useRouter } from "expo-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthError, resetPasswordSchema, useAuth, type ResetPasswordForm } from "@school/shared";
import { establishRecoverySession } from "../../src/lib/auth";
import { Button, ErrorText, Field, Screen, Title } from "../../src/components/ui";

export default function ResetPassword() {
  const url = Linking.useURL();
  const router = useRouter();
  const { completeRecovery } = useAuth();
  const [state, setState] = useState<"checking" | "ok" | "invalid">("checking");
  const [err, setErr] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ResetPasswordForm>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { newPassword: "", confirmPassword: "" } });

  useEffect(() => {
    if (url === null) return; // wait for the initial URL
    let alive = true;
    (async () => { const ok = url ? await establishRecoverySession(url) : false; if (alive) setState(ok ? "ok" : "invalid"); })();
    return () => { alive = false; };
  }, [url]);

  const submit = handleSubmit(async (v) => {
    setErr(null);
    try { await completeRecovery(v.newPassword); router.replace("/(auth)/login" as never); }
    catch (e) { setErr(e instanceof AuthError ? e.message : "Something went wrong."); }
  });

  if (state === "checking") return <Screen><ActivityIndicator /></Screen>;
  if (state === "invalid") return <Screen><Title>Link invalid or expired</Title><Link href={"/(auth)/forgot-password" as never}>Request a new link</Link></Screen>;
  return (
    <Screen>
      <Title>Choose a new password</Title>
      <ErrorText>{err}</ErrorText>
      <Field control={control} name="newPassword" label="New password" secure autoCapitalize="none" error={errors.newPassword?.message} />
      <Field control={control} name="confirmPassword" label="Confirm password" secure autoCapitalize="none" error={errors.confirmPassword?.message} />
      <Button title="Update password" onPress={submit} loading={isSubmitting} />
    </Screen>
  );
}
