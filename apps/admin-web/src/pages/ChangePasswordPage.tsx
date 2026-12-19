import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { AuthError, changePasswordSchema, useAuth, type ChangePasswordForm } from "@school/shared";
import { PasswordField } from "../components/PasswordField";

/** Forced on first login (temporary password) and reusable for voluntary changes later. */
export default function ChangePasswordPage() {
  const { user, changePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<ChangePasswordForm>({ resolver: zodResolver(changePasswordSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try { await changePassword(v.currentPassword, v.newPassword); navigate("/", { replace: true }); }
    catch (e) { setFormError(e instanceof AuthError ? e.message : "Something went wrong."); }
  });

  return (
    <div className="center"><form className="card" onSubmit={onSubmit} noValidate>
      <h1>{user?.mustChangePassword ? "Set a new password" : "Change password"}</h1>
      {user?.mustChangePassword && <p className="notice">You signed in with a temporary password. Choose your own to continue.</p>}
      {formError && <p className="error" role="alert">{formError}</p>}
      <PasswordField label="Current password" autoComplete="current-password" {...register("currentPassword")} error={errors.currentPassword?.message} />
      <PasswordField label="New password" autoComplete="new-password" {...register("newPassword")} error={errors.newPassword?.message} />
      <PasswordField label="Confirm new password" autoComplete="new-password" {...register("confirmPassword")} error={errors.confirmPassword?.message} />
      <p className="hint">At least 10 characters with upper-case, lower-case and a number.</p>
      <button type="submit" disabled={isSubmitting}>Update password</button>
      <button type="button" className="ghost" onClick={() => void signOut()}>Sign out</button>
    </form></div>
  );
}
