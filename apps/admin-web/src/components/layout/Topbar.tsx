import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@school/shared";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
      <button type="button" onClick={onMenu} aria-label="Open navigation menu" className="rounded-lg p-2 hover:bg-slate-500/10 lg:hidden">☰</button>
      <div className="hidden text-sm text-slate-500 lg:block">School Management System</div>
      <div ref={ref} className="relative ml-auto">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-500/10">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white">{(user?.fullName ?? "?").charAt(0).toUpperCase()}</span>
          <span className="hidden text-left sm:block"><span className="block font-medium leading-tight">{user?.fullName}</span><span className="block text-xs capitalize text-slate-500">{user?.role}</span></span>
        </button>
        {open && (
          <div role="menu" className="absolute right-0 mt-2 w-48 rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <Link role="menuitem" to="/change-password" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 hover:bg-slate-500/10">Change password</Link>
            <button role="menuitem" type="button" onClick={() => void signOut()} className="block w-full rounded-md px-3 py-2 text-left hover:bg-slate-500/10">Sign out</button>
          </div>)}
      </div>
    </header>
  );
}
