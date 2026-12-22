import { supabase } from "../auth";

export interface SubjectRow {
  id: string;
  name: string;
  code: string;
  shortName: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectAssignmentRow {
  id: string;
  academicYearId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  sectionId: string | null;
  sectionName: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectClassOption {
  id: string;
  name: string;
}

export interface SubjectSectionOption {
  id: string;
  name: string;
  classId: string;
}

export interface SubjectTeacherOption {
  id: string;
  name: string;
  employeeNumber: string;
}

export async function fetchSubjects(): Promise<SubjectRow[]> {
  const { data, error } = await supabase
    .from("subjects")
    .select("id,name,code,short_name,description,is_active,created_at,updated_at")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    shortName: row.short_name,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function fetchSubjectScope(yearId: string) {
  const [{ data: classes, error: classError }, { data: sections, error: sectionError }] = await Promise.all([
    supabase.from("school_classes").select("id,name").eq("academic_year_id", yearId).eq("is_active", true).order("name"),
    supabase.from("class_sections").select("id,name,class_id").eq("is_active", true).order("name"),
  ]);
  if (classError) throw classError;
  if (sectionError) throw sectionError;
  const classIds = new Set((classes ?? []).map((row) => row.id));
  return {
    classes: (classes ?? []).map((row) => ({ id: row.id, name: row.name })) as SubjectClassOption[],
    sections: (sections ?? [])
      .filter((row) => classIds.has(row.class_id))
      .map((row) => ({ id: row.id, name: row.name, classId: row.class_id })) as SubjectSectionOption[],
  };
}

export async function fetchSubjectTeachers(): Promise<SubjectTeacherOption[]> {
  const [{ data: teachers, error: teacherError }, { data: profiles, error: profileError }] = await Promise.all([
    supabase.from("teachers").select("id,user_id,employee_number").order("employee_number"),
    supabase.from("profiles").select("id,full_name"),
  ]);
  if (teacherError) throw teacherError;
  if (profileError) throw profileError;
  const names = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));
  return (teachers ?? []).map((row) => ({
    id: row.id,
    name: names.get(row.user_id) ?? "Unnamed teacher",
    employeeNumber: row.employee_number,
  }));
}

export async function fetchSubjectAssignments(yearId: string): Promise<SubjectAssignmentRow[]> {
  const { data: assignments, error } = await supabase
    .from("subject_teacher_assignments")
    .select("id,academic_year_id,subject_id,teacher_id,class_id,section_id,is_active,created_at,updated_at")
    .eq("academic_year_id", yearId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!assignments?.length) return [];

  const subjectIds = [...new Set(assignments.map((row) => row.subject_id))];
  const teacherIds = [...new Set(assignments.map((row) => row.teacher_id))];
  const classIds = [...new Set(assignments.map((row) => row.class_id))];
  const sectionIds = [...new Set(assignments.map((row) => row.section_id).filter((id): id is string => !!id))];

  const [{ data: subjects }, { data: teachers }, { data: profiles }, { data: classes }, { data: sections }] =
    await Promise.all([
      supabase.from("subjects").select("id,name,code").in("id", subjectIds),
      supabase.from("teachers").select("id,user_id").in("id", teacherIds),
      supabase.from("profiles").select("id,full_name"),
      supabase.from("school_classes").select("id,name").in("id", classIds),
      sectionIds.length
        ? supabase.from("class_sections").select("id,name").in("id", sectionIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  const subjectNames = new Map((subjects ?? []).map((row) => [row.id, row]));
  const classNames = new Map((classes ?? []).map((row) => [row.id, row.name]));
  const sectionNames = new Map((sections ?? []).map((row) => [row.id, row.name]));
  const profileNames = new Map((profiles ?? []).map((row) => [row.id, row.full_name]));
  const teacherUsers = new Map((teachers ?? []).map((row) => [row.id, row.user_id]));

  return assignments.map((row) => {
    const subject = subjectNames.get(row.subject_id);
    return {
      id: row.id,
      academicYearId: row.academic_year_id,
      subjectId: row.subject_id,
      subjectName: subject?.name ?? "Unknown subject",
      subjectCode: subject?.code ?? "",
      teacherId: row.teacher_id,
      teacherName: profileNames.get(teacherUsers.get(row.teacher_id) ?? "") ?? "Unknown teacher",
      classId: row.class_id,
      className: classNames.get(row.class_id) ?? "Unknown class",
      sectionId: row.section_id,
      sectionName: row.section_id ? sectionNames.get(row.section_id) ?? null : null,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export async function upsertSubject(input: {
  id?: string;
  name: string;
  code: string;
  shortName: string;
  description: string;
  isActive: boolean;
}) {
  const values = {
    name: input.name,
    code: input.code,
    short_name: input.shortName || null,
    description: input.description || null,
    is_active: input.isActive,
    updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await supabase.from("subjects").update(values).eq("id", input.id)
    : await supabase.from("subjects").insert(values);
  if (error) throw error;
}

export async function setSubjectActive(id: string, isActive: boolean) {
  const { error } = await supabase.from("subjects").update({
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export async function deleteSubject(id: string) {
  const { error } = await supabase.rpc("delete_subject", { p_id: id });
  if (error) throw error;
}

export async function upsertSubjectAssignment(input: {
  id?: string;
  academicYearId: string;
  subjectId: string;
  teacherId: string;
  classId: string;
  sectionId: string | null;
  isActive: boolean;
}) {
  const values = {
    academic_year_id: input.academicYearId,
    subject_id: input.subjectId,
    teacher_id: input.teacherId,
    class_id: input.classId,
    section_id: input.sectionId,
    is_active: input.isActive,
    updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await supabase.from("subject_teacher_assignments").update(values).eq("id", input.id)
    : await supabase.from("subject_teacher_assignments").insert(values);
  if (error) throw error;
}

export async function setSubjectAssignmentActive(id: string, isActive: boolean) {
  const { error } = await supabase.from("subject_teacher_assignments").update({
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export async function deleteSubjectAssignment(id: string) {
  const { error } = await supabase.rpc("delete_subject_assignment", { p_id: id });
  if (error) throw error;
}
