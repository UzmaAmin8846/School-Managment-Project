import type { ReactNode } from "react";
import { Spinner } from "./Spinner";
export function StatCard({ label, value, hint, loading, error, icon }: { label: string; value?: ReactNode; hint?: string; loading?: boolean; error?: boolean; icon?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400"><span>{label}</span>{icon && <span aria-hidden="true">{icon}</span>}</div>
      <div className="mt-2 text-3xl font-bold tabular-nums" aria-live="polite">
        {loading ? <Spinner label={`Loading ${label}`} /> : error ? <span className="text-base font-medium text-red-600">Unavailable</span> : value}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}
