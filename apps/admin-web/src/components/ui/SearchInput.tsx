import { useEffect, useState } from "react";
import { useDebouncedValue } from "../../lib/useDebouncedValue";

/** Debounced search box. Calls onSearch(trimmedValue) 300 ms after typing stops. */
export function SearchInput({ onSearch, placeholder = "Search…", label = "Search", initial = "" }:
  { onSearch: (q: string) => void; placeholder?: string; label?: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  const debounced = useDebouncedValue(value.trim(), 300);
  useEffect(() => { onSearch(debounced); }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-full sm:w-72">
      <input type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={label}
        className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600" />
    </div>
  );
}
