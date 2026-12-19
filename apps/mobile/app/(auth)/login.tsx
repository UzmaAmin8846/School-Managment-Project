import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Link } from "expo-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AuthError, emailLoginSchema, studentLoginSchema, useAuth, type EmailLoginForm, type StudentLoginForm } from "@school/shared";
import { Button, ErrorText, Field, NoticeText, Screen, Title } from "../../src/components/ui";

export default function Login() {
  const [mode, setMode] = useState<"student" | "teacher">("student");
  const { notice, clearNotice } = useAuth();
  return (
    <Screen>
      <Title>Sign in</Title>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["student", "teacher"] as const).map((m) => (
          <Pressable key={m} onPress={() => { setMode(m); clearNotice(); }} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
            style={{ flex: 1, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#8886", backgroundColor: mode === m ? "#2f6fed22" : "transparent", alignItems: "center" }}>
            <Text style={{ fontWeight: mode === m ? "700" : "400" }}>{m === "student" ? "Student / Parent" : "Teacher"}</Text>
          </Pressable>
        ))}
      </View>
      <NoticeText>{notice}</NoticeText>
      {mode === "student" ? <StudentForm /> : <TeacherForm />}
    </Screen>
  );
}

function StudentForm() {
  const { signInWithRollNumber, clearNotice } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<StudentLoginForm>({ resolver: zodResolver(studentLoginSchema), defaultValues: { rollNumber: "", password: "" } });
  const submit = handleSubmit(async (v) => {
    setErr(null); clearNotice();
    try { await signInWithRollNumber(v.rollNumber, v.password); } // AuthGate routes on success
    catch (e) { setErr(e instanceof AuthError ? e.message : "Something went wrong."); }
  });
  return (<>
    <ErrorText>{err}</ErrorText>
    <Field control={control} name="rollNumber" label="Roll Number" autoCapitalize="characters" error={errors.rollNumber?.message} />
    <Field control={control} name="password" label="Password" secure autoCapitalize="none" autoComplete="current-password" error={errors.password?.message} />
    <Button title="Sign in" onPress={submit} loading={isSubmitting} />
    <Text style={{ opacity: 0.7 }}>Forgot your password? Ask the school office to reset it.</Text>
  </>);
}

function TeacherForm() {
  const { signInWithEmail, clearNotice } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<EmailLoginForm>({ resolver: zodResolver(emailLoginSchema), defaultValues: { email: "", password: "" } });
  const submit = handleSubmit(async (v) => {
    setErr(null); clearNotice();
    try { await signInWithEmail(v.email, v.password); }
    catch (e) { setErr(e instanceof AuthError ? e.message : "Something went wrong."); }
  });
  return (<>
    <ErrorText>{err}</ErrorText>
    <Field control={control} name="email" label="Email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={errors.email?.message} />
    <Field control={control} name="password" label="Password" secure autoCapitalize="none" autoComplete="current-password" error={errors.password?.message} />
    <Button title="Sign in" onPress={submit} loading={isSubmitting} />
    <Link href={"/(auth)/forgot-password" as never} style={{ textAlign: "center" }}>Forgot password?</Link>
  </>);
}
