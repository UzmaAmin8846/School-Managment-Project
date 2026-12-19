import { useState } from "react";
import { Link } from "expo-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordSchema, useAuth, type ForgotPasswordForm } from "@school/shared";
import { Button, Field, NoticeText, Screen, Title } from "../../src/components/ui";

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();
  const [sent, setSent] = useState(false);
  const { control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ForgotPasswordForm>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  const submit = handleSubmit(async (v) => { await requestPasswordReset(v.email); setSent(true); });
  return (
    <Screen>
      <Title>Reset password</Title>
      {sent ? <NoticeText>If an account exists for that email, a reset link has been sent.</NoticeText> : <>
        <Field control={control} name="email" label="Email" keyboardType="email-address" autoCapitalize="none" error={errors.email?.message} />
        <Button title="Send reset link" onPress={submit} loading={isSubmitting} /></>}
      <Link href={"/(auth)/login" as never} style={{ textAlign: "center" }}>Back to sign in</Link>
    </Screen>
  );
}
