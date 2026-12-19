import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { forgotPasswordSchema, useAuth, type ForgotPasswordForm } from "@school/shared";
import { TextField } from "../components/PasswordField";

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ForgotPasswordForm>({ resolver: zodResolver(forgotPasswordSchema) });
  const onSubmit = handleSubmit(async (v) => { await requestPasswordReset(v.email); setSent(true); });

  return (
    <div className="center"><form className="card" onSubmit={onSubmit} noValidate>
      <h1>Reset password</h1>
      {sent ? <p className="notice" role="status">If an account exists for that email, a reset link has been sent.</p> : <>
        <TextField label="Email" type="email" autoComplete="username" {...register("email")} error={errors.email?.message} />
        <button type="submit" disabled={isSubmitting}>Send reset link</button></>}
      <p><Link to="/login">Back to sign in</Link></p>
    </form></div>
  );
}
