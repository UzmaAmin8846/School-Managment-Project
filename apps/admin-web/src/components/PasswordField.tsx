import { forwardRef, useState, type InputHTMLAttributes } from "react";

interface Props extends InputHTMLAttributes<HTMLInputElement> { label: string; error?: string; }

export const PasswordField = forwardRef<HTMLInputElement, Props>(function PasswordField({ label, error, id, ...rest }, ref) {
  const [visible, setVisible] = useState(false);
  const inputId = id ?? rest.name;
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <div className="row">
        <input ref={ref} id={inputId} type={visible ? "text" : "password"} autoComplete="off" {...rest} />
        <button type="button" className="ghost" onClick={() => setVisible((v) => !v)} aria-pressed={visible}>
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
});

export const TextField = forwardRef<HTMLInputElement, Props>(function TextField({ label, error, id, ...rest }, ref) {
  const inputId = id ?? rest.name;
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <input ref={ref} id={inputId} {...rest} />
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
});
