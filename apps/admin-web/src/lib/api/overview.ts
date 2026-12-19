// Real queries against the real database. RLS decides what the caller may see; the dashboard only ever runs as an Admin.
import { supabase } from "../auth";
import type { AuditLogRow, ProfileRow } from "../../types/database";

export interface OverviewCounts { students: number; teachers: number; inactiveAccounts: number; awaitingFirstLogin: number; }
export interface ActivityItem { id: number; action: string; entityType: string; entityId: string | null; actorName: string | null; createdAt: string; }

const head = (table: string) => supabase.from(table).select("id", { count: "exact", head: true });

export async function fetchOverviewCounts(): Promise<OverviewCounts> {
  const [students, teachers, inactive, pending] = await Promise.all([
    head("students"),
    head("teachers"),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", false),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("must_change_password", true).eq("is_active", true),
  ]);
  for (const r of [students, teachers, inactive, pending]) if (r.error) throw r.error;
  return { students: students.count ?? 0, teachers: teachers.count ?? 0, inactiveAccounts: inactive.count ?? 0, awaitingFirstLogin: pending.count ?? 0 };
}

export async function fetchRecentActivity(limit = 8): Promise<ActivityItem[]> {
  const { data, error } = await supabase.from("audit_logs")
    .select("id, actor_id, action, entity_type, entity_id, created_at").order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as Pick<AuditLogRow, "id" | "actor_id" | "action" | "entity_type" | "entity_id" | "created_at">[];
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (actorIds.length) {
    const { data: profs, error: pErr } = await supabase.from("profiles").select("id, full_name").in("id", actorIds);
    if (pErr) throw pErr;
    for (const p of (profs ?? []) as Pick<ProfileRow, "id" | "full_name">[]) names.set(p.id, p.full_name);
  }
  return rows.map((r) => ({ id: r.id, action: r.action, entityType: r.entity_type, entityId: r.entity_id,
    actorName: r.actor_id ? names.get(r.actor_id) ?? null : null, createdAt: r.created_at }));
}

const LABELS: Record<string, string> = {
  "account.create": "Account created", "account.activate": "Account activated", "account.deactivate": "Account deactivated",
  "account.update": "Account updated",
  "password.change": "Password changed", "password.admin_reset": "Password reset by admin",
};
export const describeAction = (action: string) => LABELS[action] ?? action.replace(/[._]/g, " ");
