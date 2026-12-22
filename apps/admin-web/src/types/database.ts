// Row types for tables that exist TODAY (Phase 1 + Module 1). Hand-written on purpose: the generated
// Supabase types need your linked project. Once linked you can replace this file with
//   npx supabase gen types typescript --linked > src/types/database.generated.ts
// Each later module appends the tables it creates.
import type { AppRole } from "@school/shared";

export interface ProfileRow {
  id: string; full_name: string; email: string | null; phone: string | null; avatar_url: string | null;
  is_active: boolean; must_change_password: boolean; created_by: string | null; created_at: string; updated_at: string;
}
export interface UserRoleRow { user_id: string; role: AppRole; }
export interface StudentRow {
  id: string; user_id: string; roll_number: string; admission_number: string | null; date_of_birth: string | null; created_at: string;
}
export interface TeacherRow {
  id: string; user_id: string; employee_number: string; qualification: string | null; created_at: string;
}
export interface AuditLogRow {
  id: number; actor_id: string | null; action: string; entity_type: string; entity_id: string | null;
  metadata: Record<string, unknown>; created_at: string;
}

export interface AcademicYearRow {
  id: string; name: string; start_date: string; end_date: string;
  is_current: boolean; is_active: boolean; created_at: string; updated_at: string;
}
export interface SchoolClassRow {
  id: string; academic_year_id: string; name: string; grade_level: number | null;
  display_order: number; is_active: boolean; created_at: string; updated_at: string;
}
export interface ClassSectionRow {
  id: string; class_id: string; name: string; capacity: number;
  class_teacher_id: string | null; is_active: boolean; created_at: string; updated_at: string;
}
