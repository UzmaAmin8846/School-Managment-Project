import { supabase } from "../auth";

export type TeacherActiveFilter = "all" | "active" | "inactive";
export type TeacherPendingFilter = "all" | "pending" | "complete";
export type TeacherSortKey = "full_name" | "employee_number" | "created_at";

export interface TeacherRow {
  userId: string;
  teacherId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  employeeNumber: string;
  qualification: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface TeacherFilters {
  search: string;
  active: TeacherActiveFilter;
  pending: TeacherPendingFilter;
  qualification: string;
  page: number;
  pageSize: number;
  sortKey: TeacherSortKey;
  sortDir: "asc" | "desc";
}

export interface PagedTeachers { rows: TeacherRow[]; total: number }

interface RpcRow {
  user_id: string; teacher_id: string; full_name: string; email: string | null; phone: string | null;
  employee_number: string; qualification: string | null; is_active: boolean;
  must_change_password: boolean; created_at: string; total_count: number;
}

export async function fetchTeachers(filters: TeacherFilters): Promise<PagedTeachers> {
  const { data, error } = await supabase.rpc("list_teachers", {
    p_search: filters.search.trim(),
    p_active: filters.active,
    p_pending: filters.pending,
    p_qualification: filters.qualification.trim(),
    p_page: filters.page,
    p_page_size: filters.pageSize,
    p_sort_key: filters.sortKey,
    p_sort_dir: filters.sortDir,
  });
  if (error) throw error;
  const rows = (data ?? []) as RpcRow[];
  return {
    rows: rows.map((r) => ({
      userId: r.user_id,
      teacherId: r.teacher_id,
      fullName: r.full_name,
      email: r.email,
      phone: r.phone,
      employeeNumber: r.employee_number,
      qualification: r.qualification,
      isActive: r.is_active,
      mustChangePassword: r.must_change_password,
      createdAt: r.created_at,
    })),
    total: rows[0]?.total_count ?? 0,
  };
}

export interface CreateTeacherInput {
  role: "teacher";
  full_name: string;
  email: string;
  phone?: string | null;
  employee_number: string;
  qualification?: string | null;
}

export interface CreatedTeacher {
  user_id: string;
  role: "teacher";
  login_identifier: string;
  temporary_password: string;
  must_change_password: boolean;
}

export async function createTeacher(input: CreateTeacherInput): Promise<CreatedTeacher> {
  const { data, error } = await supabase.functions.invoke("create-user", { body: input });
  if (error) throw await functionError(error, "Could not create teacher.");
  return data as CreatedTeacher;
}

export interface UpdateTeacherInput {
  user_id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  employee_number: string;
  qualification?: string | null;
}

export async function updateTeacher(input: UpdateTeacherInput): Promise<void> {
  const { error } = await supabase.functions.invoke("update-teacher", { body: input });
  if (error) throw await functionError(error, "Could not update teacher.");
}

export async function setTeacherActive(userId: string, active: boolean): Promise<void> {
  const { error } = await supabase.functions.invoke("set-account-active", {
    body: { user_id: userId, active },
  });
  if (error) throw await functionError(error, "Could not change account status.");
}

async function functionError(error: unknown, fallback: string): Promise<Error> {
  const e = error as { context?: Response; status?: number; message?: string };
  const context = e.context;
  if (context instanceof Response) {
    try {
      const body = await context.clone().text();
      if (body) {
        try {
          const parsed = JSON.parse(body) as { error?: string; message?: string; code?: string };
          if (parsed.error) return new Error(`${parsed.error}${parsed.code ? ` (${parsed.code})` : ""}`);
          if (parsed.message) return new Error(parsed.message);
        } catch {
          return new Error(body);
        }
      }
    } catch { /* fall through */ }
  }
  if (e.status === 0 || /fetch|network/i.test(e.message ?? "")) {
    return new Error("Network problem. Check your connection and try again.");
  }
  if (e.status) return new Error(`${fallback} (${e.status})`);
  return new Error(fallback);
}
