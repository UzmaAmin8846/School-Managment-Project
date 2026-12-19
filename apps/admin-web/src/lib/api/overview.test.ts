import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal chainable stand-in for the supabase query builder.
const results: Record<string, any> = {};
const calls: string[] = [];
function builder(table: string) {
  const b: any = { _table: table, _filters: [] as string[] };
  b.select = (_c: string, o?: any) => { b._head = !!o?.head; return b; };
  b.eq = (col: string, v: unknown) => { b._filters.push(`${col}=${v}`); return b; };
  b.in = () => b; b.order = () => b; b.limit = () => b;
  b.then = (res: any, rej: any) => { const key = [table, ...b._filters].join("|"); calls.push(key); return Promise.resolve(results[key] ?? results[table] ?? { data: [], count: 0, error: null }).then(res, rej); };
  return b;
}
vi.mock("../auth", () => ({ supabase: { from: (t: string) => builder(t) } }));
import { fetchOverviewCounts, fetchRecentActivity } from "./overview";

beforeEach(() => { for (const k of Object.keys(results)) delete results[k]; calls.length = 0; });

describe("fetchOverviewCounts", () => {
  it("returns the four counts and filters correctly", async () => {
    results.students = { count: 120, error: null }; results.teachers = { count: 9, error: null };
    results["profiles|is_active=false"] = { count: 3, error: null };
    results["profiles|must_change_password=true|is_active=true"] = { count: 7, error: null };
    expect(await fetchOverviewCounts()).toEqual({ students: 120, teachers: 9, inactiveAccounts: 3, awaitingFirstLogin: 7 });
  });
  it("throws the database error instead of showing wrong numbers", async () => {
    results.students = { count: null, error: { code: "42501", message: "denied" } };
    await expect(fetchOverviewCounts()).rejects.toMatchObject({ code: "42501" });
  });
});
describe("fetchRecentActivity", () => {
  it("joins actor names and tolerates system actions", async () => {
    results.audit_logs = { error: null, data: [
      { id: 2, actor_id: "u1", action: "account.create", entity_type: "profile", entity_id: "x", created_at: "2026-01-01T00:00:00Z" },
      { id: 1, actor_id: null, action: "password.change", entity_type: "profile", entity_id: null, created_at: "2026-01-01T00:00:00Z" }] };
    results.profiles = { error: null, data: [{ id: "u1", full_name: "School Admin" }] };
    const r = await fetchRecentActivity();
    expect(r.map((x) => x.actorName)).toEqual(["School Admin", null]);
  });
  it("skips the profile lookup when nobody acted", async () => {
    results.audit_logs = { error: null, data: [] };
    expect(await fetchRecentActivity()).toEqual([]); expect(calls).toEqual(["audit_logs"]);
  });
});
