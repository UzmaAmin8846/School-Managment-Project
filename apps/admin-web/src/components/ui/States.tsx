import type { ReactNode } from "react";
import { toUserMessage } from "../../lib/errors";
import { Button } from "./Button";
import { Spinner } from "./Spinner";

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
export function ErrorState({ error, onRetry, title = "Could not load data" }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <p className="text-base font-semibold text-red-700 dark:text-red-400">{title}</p>
      <p className="max-w-md text-sm text-slate-600 dark:text-slate-300">{toUserMessage(error)}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500"><Spinner label={label} /><span>{label}</span></div>;
}
