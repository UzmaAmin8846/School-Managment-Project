import { useState, type ReactNode } from "react";
import { toUserMessage } from "../../lib/errors";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface Props {
  open: boolean; title: string; description: ReactNode; confirmLabel?: string; cancelLabel?: string;
  destructive?: boolean; onConfirm: () => void | Promise<void>; onCancel: () => void;
}
/** Confirmation for any destructive/irreversible action. Shows the failure inside the dialog; closes itself only on success. */
export function ConfirmDialog({ open, title, description, confirmLabel = "Confirm", cancelLabel = "Cancel", destructive = false, onConfirm, onCancel }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setPending(true); setError(null);
    try { await onConfirm(); } catch (e) { setError(toUserMessage(e)); } finally { setPending(false); }
  };
  return (
    <Modal open={open} onClose={() => { if (!pending) { setError(null); onCancel(); } }} title={title} size="sm" dismissible={!pending}
      footer={<>
        <Button variant="secondary" onClick={() => { setError(null); onCancel(); }} disabled={pending} data-autofocus>{cancelLabel}</Button>
        <Button variant={destructive ? "danger" : "primary"} onClick={run} loading={pending}>{confirmLabel}</Button>
      </>}>
      <div className="text-sm text-slate-700 dark:text-slate-300">{description}</div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </Modal>
  );
}
