import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthError, emailLoginSchema, useAuth, type EmailLoginForm } from "@school/shared";
import { PasswordField, TextField } from "../components/PasswordField";

export default function LoginPage() {
  const { signInWithEmail, notice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<EmailLoginForm>({ resolver: zodResolver(emailLoginSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null); clearNotice();
    try {
      const user = await signInWithEmail(v.email, v.password);
      navigate(user.mustChangePassword ? "/change-password" : from, { replace: true });
    } catch (e) { setFormError(e instanceof AuthError ? e.message : "Something went wrong."); }
  });

  return (
    <div className="center"><form className="card" onSubmit={onSubmit} noValidate>
      <h1>Admin sign in</h1>
      {notice && <p className="notice" role="status">{notice}</p>}
      {formError && <p className="error" role="alert">{formError}</p>}
      <TextField label="Email" type="email" autoComplete="username" {...register("email")} error={errors.email?.message} />
      <PasswordField label="Password" autoComplete="current-password" {...register("password")} error={errors.password?.message} />
      <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : "Sign in"}</button>
      <p><Link to="/forgot-password">Forgot password?</Link></p>
    </form></div>
  );
}
