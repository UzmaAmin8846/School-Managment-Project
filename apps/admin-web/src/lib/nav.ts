export type NavStatus = "ready" | "soon";
export interface NavItem { label: string; to: string; status: NavStatus; module: number; icon: string; }
export interface NavGroup { title: string; items: NavItem[]; }

/** Single source of truth for the sidebar. Modules flip from "soon" to "ready" as they are approved and delivered. */
export const NAV: NavGroup[] = [
  { title: "Main", items: [{ label: "Overview", to: "/", status: "ready", module: 1, icon: "▦" }] },
  { title: "People", items: [
    { label: "Students", to: "/students", status: "soon", module: 4, icon: "🎓" },
    { label: "Teachers", to: "/teachers", status: "ready", module: 3, icon: "👩‍🏫" },
  ] },
  { title: "Academics", items: [
    { label: "Classes & Sections", to: "/classes", status: "ready", module: 2, icon: "🏫" },
    { label: "Transfers & Shuffle", to: "/transfers", status: "ready", module: 5, icon: "🔀" },
    { label: "Subjects & Assignments", to: "/subjects", status: "ready", module: 6, icon: "📚" },
    { label: "Attendance", to: "/attendance", status: "soon", module: 6, icon: "✅" },
    { label: "Exams & Results", to: "/exams", status: "soon", module: 7, icon: "📝" },
    { label: "Timetable & Homework", to: "/timetable", status: "soon", module: 9, icon: "🗓" },
  ] },
  { title: "Finance", items: [{ label: "Fees & Payments", to: "/fees", status: "soon", module: 8, icon: "💳" }] },
  { title: "Communication", items: [{ label: "Announcements", to: "/announcements", status: "soon", module: 9, icon: "📣" }] },
  { title: "Administration", items: [
    { label: "Reports", to: "/reports", status: "soon", module: 10, icon: "📊" },
    { label: "Settings & Roles", to: "/settings", status: "soon", module: 11, icon: "⚙" },
    { label: "Audit Log", to: "/audit", status: "soon", module: 11, icon: "🧾" },
  ] },
];
