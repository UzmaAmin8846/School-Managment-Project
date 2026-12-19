import type { ReactNode } from "react";
import { EmptyState, ErrorState, LoadingState } from "./States";
import { Pagination } from "./Pagination";

export interface Column<T> {
  key: string; header: string; cell: (row: T) => ReactNode;
  /** Server-side sort column (database column name). Omit for non-sortable columns. */
  sortKey?: string; className?: string; hideOnMobile?: boolean;
}
export interface SortState { key: string; dir: "asc" | "desc"; }

interface Props<T> {
  caption: string; columns: Column<T>[]; rows: T[] | undefined; getRowId: (row: T) => string;
  isLoading?: boolean; isFetching?: boolean; error?: unknown; onRetry?: () => void;
  emptyTitle?: string; emptyDescription?: string; emptyAction?: ReactNode;
  sort?: SortState; onSortChange?: (s: SortState) => void;
  page: number; pageSize: number; total: number; onPageChange: (p: number) => void; onPageSizeChange?: (s: number) => void;
  onRowClick?: (row: T) => void;
}

/** Server-driven table (sorting, paging and filtering happen in the query). Handles loading / error / empty states. */
export function DataTable<T>(p: Props<T>) {
  const { columns, rows, sort, onSortChange } = p;
  const toggle = (key: string) => onSortChange?.({ key, dir: sort?.key === key && sort.dir === "asc" ? "desc" : "asc" });
  const showTable = !p.isLoading && !p.error && rows && rows.length > 0;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-busy={p.isFetching || p.isLoading}>
      {p.isLoading && <LoadingState />}
      {!p.isLoading && p.error ? <ErrorState error={p.error} onRetry={p.onRetry} /> : null}
      {!p.isLoading && !p.error && rows && rows.length === 0 &&
        <EmptyState title={p.emptyTitle ?? "Nothing here yet"} description={p.emptyDescription} action={p.emptyAction} />}
      {showTable && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">{p.caption}</caption>
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>{columns.map((c) => {
                const active = c.sortKey && sort?.key === c.sortKey;
                return (
                  <th key={c.key} scope="col" aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={`px-4 py-3 font-semibold ${c.hideOnMobile ? "hidden md:table-cell" : ""} ${c.className ?? ""}`}>
                    {c.sortKey && onSortChange ? (
                      <button type="button" onClick={() => toggle(c.sortKey!)} className="inline-flex items-center gap-1 uppercase hover:text-slate-900 dark:hover:text-white">
                        {c.header}<span aria-hidden="true">{active ? (sort!.dir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>) : c.header}
                  </th>);
              })}</tr>
            </thead>
            <tbody className={`divide-y divide-slate-100 dark:divide-slate-800 ${p.isFetching ? "opacity-70" : ""}`}>
              {rows!.map((row) => (
                <tr key={p.getRowId(row)} onClick={p.onRowClick ? () => p.onRowClick!(row) : undefined}
                  className={p.onRowClick ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50" : ""}>
                  {columns.map((c) => <td key={c.key} className={`px-4 py-3 ${c.hideOnMobile ? "hidden md:table-cell" : ""} ${c.className ?? ""}`}>{c.cell(row)}</td>)}
                </tr>))}
            </tbody>
          </table>
        </div>)}
      {!p.error && !p.isLoading && p.total > 0 && (
        <Pagination page={p.page} pageSize={p.pageSize} total={p.total} onPageChange={p.onPageChange} onPageSizeChange={p.onPageSizeChange} disabled={p.isFetching} />)}
    </div>
  );
}
