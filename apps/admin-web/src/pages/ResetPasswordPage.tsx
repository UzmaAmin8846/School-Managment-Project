import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate } from "react-router-dom";
import { AuthError, resetPasswordSchema, useAuth, type ResetPasswordForm } from "@school/shared";
import { PasswordField } from "../components/PasswordField";
import { supabase } from "../lib/auth";

/** Opened from the emailed link. supabase-js (PKCE) exchanges ?code= for a recovery session automatically. */
export default function ResetPasswordPage() {
  const { completeRecovery } = useAuth();
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ResetPasswordForm>({ resolver: zodResolver(resetPasswordSchema) });

  useEffect(() => {
    let cancelled = false;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" && !cancelled) setReady("ok");
    });
    const t = setTimeout(async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!cancelled) setReady((r) => (r === "ok" ? r : s.session ? "ok" : "invalid"));
    }, 2500);
    return () => { cancelled = true; clearTimeout(t); data.subscription.unsubscribe(); };
  }, []);

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try { await completeRecovery(v.newPassword); navigate("/login", { replace: true }); }
    catch (e) { setFormError(e instanceof AuthError ? e.message : "Something went wrong."); }
  });

  if (ready === "checking") return <div className="center"><p>Verifying link…</p></div>;
  if (ready === "invalid") return <div className="center"><div className="card">
    <h1>Link invalid or expired</h1><p><Link to="/forgot-password">Request a new link</Link></p></div></div>;
  return (
    <div className="center"><form className="card" onSubmit={onSubmit} noValidate>
      <h1>Choose a new password</h1>
      {formError && <p className="error" role="alert">{formError}</p>}
      <PasswordField label="New password" autoComplete="new-password" {...register("newPassword")} error={errors.newPassword?.message} />
      <PasswordField label="Confirm password" autoComplete="new-password" {...register("confirmPassword")} error={errors.confirmPassword?.message} />
      <button type="submit" disabled={isSubmitting}>Update password</button>
    </form></div>
  );
}
