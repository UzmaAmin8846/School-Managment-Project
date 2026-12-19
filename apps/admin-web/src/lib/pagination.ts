export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
/** 1-based page -> inclusive 0-based range, as expected by supabase `.range(from, to)`. */
export function pageRange(page: number, pageSize: number): { from: number; to: number } {
  const p = Math.max(1, Math.floor(page)); const s = Math.max(1, Math.floor(pageSize));
  return { from: (p - 1) * s, to: p * s - 1 };
}
export const totalPages = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
export const clampPage = (page: number, total: number, pageSize: number) => Math.min(Math.max(1, page), totalPages(total, pageSize));
export interface Paged<T> { rows: T[]; total: number; }
