import { PAGE_SIZES, totalPages } from "../../lib/pagination";
import { Button } from "./Button";

interface Props { page: number; pageSize: number; total: number; onPageChange: (p: number) => void; onPageSizeChange?: (s: number) => void; disabled?: boolean; }
export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, disabled }: Props) {
  const pages = totalPages(total, pageSize);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
      <p aria-live="polite">Showing <strong>{from}–{to}</strong> of <strong>{total}</strong></p>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <label className="flex items-center gap-1">Rows
            <select className="rounded-md border border-slate-300 bg-transparent px-1 py-1 dark:border-slate-600" value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))} disabled={disabled}>
              {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>)}
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page - 1)} disabled={disabled || page <= 1}>Previous</Button>
        <span>Page {page} of {pages}</span>
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page + 1)} disabled={disabled || page >= pages}>Next</Button>
      </div>
    </nav>
  );
}
