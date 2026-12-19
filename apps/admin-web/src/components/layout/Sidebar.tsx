import { NavLink } from "react-router-dom";
import { NAV } from "../../lib/nav";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main navigation" className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4">
      <div className="px-2 text-lg font-bold tracking-tight">Frontier School <span className="block text-xs font-normal text-slate-500">Admin</span></div>
      {NAV.map((group) => (
        <div key={group.title}>
          <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.title}</p>
          <ul className="grid gap-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                {item.status === "ready" ? (
                  <NavLink to={item.to} end={item.to === "/"} onClick={onNavigate}
                    className={({ isActive }) => `flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${isActive ? "bg-brand-500/15 font-semibold text-brand-700 dark:text-brand-100" : "hover:bg-slate-500/10"}`}>
                    <span aria-hidden="true" className="w-5 text-center">{item.icon}</span>{item.label}
                  </NavLink>
                ) : (
                  <span aria-disabled="true" title={`Available in Module ${item.module}`}
                    className="flex cursor-not-allowed items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-400 dark:text-slate-600">
                    <span aria-hidden="true" className="w-5 text-center opacity-60">{item.icon}</span>{item.label}
                    <span className="ml-auto rounded bg-slate-500/15 px-1.5 text-[10px] uppercase">Soon</span>
                  </span>
                )}
              </li>))}
          </ul>
        </div>))}
    </nav>
  );
}
