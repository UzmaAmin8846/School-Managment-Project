import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId } from "react";

const control = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600 aria-[invalid=true]:border-red-500";

function Wrap({ id, label, error, hint, required, children }: { id: string; label: string; error?: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium">{label}{required && <span aria-hidden="true" className="text-red-600"> *</span>}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-slate-500">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
interface Common { label: string; error?: string; hint?: string; }
const describe = (id: string, error?: string, hint?: string) => (error ? `${id}-err` : hint ? `${id}-hint` : undefined);

export const InputField = forwardRef<HTMLInputElement, Common & InputHTMLAttributes<HTMLInputElement>>(
  function InputField({ label, error, hint, className = "", ...rest }, ref) {
    const id = useId();
    return <Wrap id={id} label={label} error={error} hint={hint} required={rest.required}>
      <input ref={ref} id={id} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} className={`${control} ${className}`} {...rest} /></Wrap>;
  });
export const SelectField = forwardRef<HTMLSelectElement, Common & SelectHTMLAttributes<HTMLSelectElement>>(
  function SelectField({ label, error, hint, className = "", children, ...rest }, ref) {
    const id = useId();
    return <Wrap id={id} label={label} error={error} hint={hint} required={rest.required}>
      <select ref={ref} id={id} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} className={`${control} ${className}`} {...rest}>{children}</select></Wrap>;
  });
export const TextareaField = forwardRef<HTMLTextAreaElement, Common & TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextareaField({ label, error, hint, className = "", ...rest }, ref) {
    const id = useId();
    return <Wrap id={id} label={label} error={error} hint={hint} required={rest.required}>
      <textarea ref={ref} id={id} rows={3} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} className={`${control} ${className}`} {...rest} /></Wrap>;
  });
