import { supabase } from "../auth";
import type { AcademicYearRow, ClassSectionRow, SchoolClassRow } from "../../types/database";

export interface AcademicYear extends AcademicYearRow {}
export interface SchoolClass extends SchoolClassRow { sectionCount: number; }
export interface ClassSection extends ClassSectionRow {
  className: string;
  studentCount: number;
  classTeacherName: string | null;
}
export interface TeacherOption { id: string; name: string; employeeNumber: string; }

export async function fetchAcademicYears(): Promise<AcademicYear[]> {
  const { data, error } = await supabase
    .from("academic_years")
    .select("id,name,start_date,end_date,is_current,is_active,created_at,updated_at")
    .order("start_date", { ascending: false });
  if (error) throw error;
  return (data ?? []) as AcademicYear[];
}

export async function fetchClasses(yearId: string): Promise<SchoolClass[]> {
  const [{ data: classes, error: classError }, { data: sections, error: sectionError }] = await Promise.all([
    supabase.from("school_classes").select("id,academic_year_id,name,grade_level,display_order,is_active,created_at,updated_at")
      .eq("academic_year_id", yearId).order("display_order").order("name"),
    supabase.from("class_sections").select("class_id").eq("is_active", true),
  ]);
  if (classError) throw classError;
  if (sectionError) throw sectionError;
  const counts = new Map<string, number>();
  for (const row of sections ?? []) counts.set(row.class_id, (counts.get(row.class_id) ?? 0) + 1);
  return ((classes ?? []) as SchoolClassRow[]).map((row) => ({ ...row, sectionCount: counts.get(row.id) ?? 0 }));
}

export async function fetchSections(classId: string): Promise<ClassSection[]> {
  const [{ data: sections, error: sectionError }, { data: enrollments, error: enrollmentError }] = await Promise.all([
    supabase.from("class_sections")
      .select("id,class_id,name,capacity,class_teacher_id,is_active,created_at,updated_at")
      .eq("class_id", classId).order("name"),
    supabase.from("student_section_enrollments").select("section_id").eq("status", "active"),
  ]);
  if (sectionError) throw sectionError;
  if (enrollmentError) throw enrollmentError;

  const teacherIds = [...new Set((sections ?? []).map((row) => row.class_teacher_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (teacherIds.length) {
    const { data: teacherRows, error: teacherError } = await supabase
      .from("teachers")
      .select("id,user_id,employee_number")
      .in("id", teacherIds);
    if (teacherError) throw teacherError;
    const userIds = (teacherRows ?? []).map((row) => row.user_id);
    if (userIds.length) {
      const { data: profiles, error: profileError } = await supabase
        .from("profiles").select("id,full_name").in("id", userIds);
      if (profileError) throw profileError;
      const profileNames = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));
      for (const teacher of teacherRows ?? []) {
        names.set(teacher.id, profileNames.get(teacher.user_id) ?? `Teacher ${teacher.employee_number}`);
      }
    }
  }

  const { data: classRow, error: classError } = await supabase
    .from("school_classes").select("name").eq("id", classId).maybeSingle();
  if (classError) throw classError;
  const counts = new Map<string, number>();
  for (const row of enrollments ?? []) counts.set(row.section_id, (counts.get(row.section_id) ?? 0) + 1);
  return ((sections ?? []) as ClassSectionRow[]).map((row) => ({
    ...row,
    className: classRow?.name ?? "",
    studentCount: counts.get(row.id) ?? 0,
    classTeacherName: row.class_teacher_id ? names.get(row.class_teacher_id) ?? null : null,
  }));
}

export async function fetchTeacherOptions(): Promise<TeacherOption[]> {
  const { data: teachers, error } = await supabase
    .from("teachers").select("id,user_id,employee_number").order("employee_number");
  if (error) throw error;
  const userIds = (teachers ?? []).map((row) => row.user_id);
  if (!userIds.length) return [];
  const { data: profiles, error: profileError } = await supabase
    .from("profiles").select("id,full_name").in("id", userIds);
  if (profileError) throw profileError;
  const names = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));
  return (teachers ?? []).map((row) => ({
    id: row.id,
    name: names.get(row.user_id) ?? "Unnamed teacher",
    employeeNumber: row.employee_number,
  }));
}

export async function upsertAcademicYear(input: {
  id?: string; name: string; startDate: string; endDate: string; isCurrent: boolean; isActive: boolean;
}) {
  let rowId = input.id;
  if (input.id) {
    const { error } = await supabase.from("academic_years").update({
      name: input.name, start_date: input.startDate, end_date: input.endDate,
      is_current: input.isCurrent, is_active: input.isActive, updated_at: new Date().toISOString(),
    }).eq("id", input.id);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from("academic_years").insert({
      name: input.name, start_date: input.startDate, end_date: input.endDate,
      is_current: input.isCurrent, is_active: input.isActive,
    }).select("id").single();
    if (error) throw error;
    rowId = data.id;
  }
  if (input.isCurrent && rowId) await setCurrentAcademicYear(rowId);
}

export async function setCurrentAcademicYear(id: string) {
  const { error } = await supabase.rpc("set_academic_year_current", { p_id: id });
  if (error) throw error;
}

export async function deleteAcademicYear(id: string) {
  const { error } = await supabase.rpc("delete_academic_year", { p_id: id });
  if (error) throw error;
}

export async function upsertClass(input: {
  id?: string; academicYearId: string; name: string; gradeLevel: number | null; displayOrder: number; isActive: boolean;
}) {
  const values = {
    academic_year_id: input.academicYearId, name: input.name, grade_level: input.gradeLevel,
    display_order: input.displayOrder, is_active: input.isActive, updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await supabase.from("school_classes").update(values).eq("id", input.id)
    : await supabase.from("school_classes").insert(values);
  if (error) throw error;
}

export async function deleteClass(id: string) {
  const { error } = await supabase.rpc("delete_school_class", { p_id: id });
  if (error) throw error;
}

export async function upsertSection(input: {
  id?: string; classId: string; name: string; capacity: number; classTeacherId: string | null; isActive: boolean;
}) {
  const values = {
    class_id: input.classId, name: input.name, capacity: input.capacity,
    class_teacher_id: input.classTeacherId, is_active: input.isActive, updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await supabase.from("class_sections").update(values).eq("id", input.id)
    : await supabase.from("class_sections").insert(values);
  if (error) throw error;
}

export async function deleteSection(id: string) {
  const { error } = await supabase.rpc("delete_class_section", { p_id: id });
  if (error) throw error;
}

export async function setAcademicYearActive(id: string, isActive: boolean) {
  const values: Record<string, unknown> = {
    is_active: isActive,
    updated_at: new Date().toISOString(),
  };
  if (!isActive) values.is_current = false;
  const { error } = await supabase.from("academic_years").update(values).eq("id", id);
  if (error) throw error;
}

export async function setClassActive(id: string, isActive: boolean) {
  const { error } = await supabase.from("school_classes").update({
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export async function setSectionActive(id: string, isActive: boolean) {
  const { error } = await supabase.from("class_sections").update({
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}
