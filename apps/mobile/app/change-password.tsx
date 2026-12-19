import { useState } from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthError, changePasswordSchema, useAuth, type ChangePasswordForm } from "@school/shared";
import { Button, ErrorText, Field, NoticeText, Screen, Title } from "../src/components/ui";

export default function ChangePassword() {
  const { user, changePassword, signOut } = useAuth();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ChangePasswordForm>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const submit = handleSubmit(async (v) => {
    setErr(null);
    try {
      const u = await changePassword(v.currentPassword, v.newPassword);
      if (u) router.replace((u.role === "teacher" ? "/(teacher)" : "/(student)") as never);
    } catch (e) { setErr(e instanceof AuthError ? e.message : "Something went wrong."); }
  });
  return (
    <Screen>
      <Title>{user?.mustChangePassword ? "Set a new password" : "Change password"}</Title>
      {user?.mustChangePassword && <NoticeText>You signed in with a temporary password. Choose your own to continue.</NoticeText>}
      <ErrorText>{err}</ErrorText>
      <Field control={control} name="currentPassword" label="Current password" secure autoCapitalize="none" error={errors.currentPassword?.message} />
      <Field control={control} name="newPassword" label="New password" secure autoCapitalize="none" error={errors.newPassword?.message} />
      <Field control={control} name="confirmPassword" label="Confirm new password" secure autoCapitalize="none" error={errors.confirmPassword?.message} />
      <Text style={{ opacity: 0.7 }}>At least 10 characters with upper-case, lower-case and a number.</Text>
      <Button title="Update password" onPress={submit} loading={isSubmitting} />
      <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
    </Screen>
  );
}
