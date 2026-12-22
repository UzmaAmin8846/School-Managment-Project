import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge, Button, ConfirmDialog, DataTable, InputField, Modal, PageHeader,
  SearchInput, SelectField, TextareaField, useToast,
} from "../components/ui";
import type { Column } from "../components/ui/DataTable";
import { fetchAcademicYears } from "../lib/api/academics";
import {
  deleteSubject, deleteSubjectAssignment, fetchSubjectAssignments, fetchSubjects,
  fetchSubjectScope, fetchSubjectTeachers, setSubjectActive, setSubjectAssignmentActive,
  upsertSubject, upsertSubjectAssignment,
  type SubjectAssignmentRow, type SubjectClassOption, type SubjectRow,
  type SubjectSectionOption, type SubjectTeacherOption,
} from "../lib/api/subjects";
import { toUserMessage } from "../lib/errors";

type Tab = "subjects" | "assignments";

const subjectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(1).max(30),
  shortName: z.string().trim().max(20),
  description: z.string().trim().max(500),
  isActive: z.boolean(),
});
type SubjectValues = z.infer<typeof subjectSchema>;

const assignmentSchema = z.object({
  subjectId: z.string().uuid(),
  teacherId: z.string().uuid(),
  classId: z.string().uuid(),
  sectionId: z.string().optional(),
  isActive: z.boolean(),
});
type AssignmentValues = z.infer<typeof assignmentSchema>;

export default function SubjectsAssignmentsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("subjects");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const subjects = useQuery({ queryKey: ["subjects", "all"], queryFn: fetchSubjects });
  const years = useQuery({ queryKey: ["academics", "years"], queryFn: fetchAcademicYears });
  const [yearId, setYearId] = useState("");
  const selectedYearId = yearId || years.data?.find((year) => year.is_current)?.id || years.data?.[0]?.id || "";
  const scope = useQuery({
    queryKey: ["subjects", "scope", selectedYearId],
    queryFn: () => fetchSubjectScope(selectedYearId),
    enabled: !!selectedYearId,
  });
  const teachers = useQuery({ queryKey: ["subjects", "teachers"], queryFn: fetchSubjectTeachers });
  const assignments = useQuery({
    queryKey: ["subjects", "assignments", selectedYearId],
    queryFn: () => fetchSubjectAssignments(selectedYearId),
    enabled: !!selectedYearId,
  });

  const [subjectModal, setSubjectModal] = useState<{ open: boolean; row?: SubjectRow }>({ open: false });
  const [assignmentModal, setAssignmentModal] = useState<{ open: boolean; row?: SubjectAssignmentRow }>({ open: false });
  const [deleteTarget, setDeleteTarget] = useState<{ type: "subject" | "assignment"; id: string; name: string } | null>(null);
  const [statusTarget, setStatusTarget] = useState<
    | { type: "subject"; id: string; name: string; isActive: boolean }
    | { type: "assignment"; id: string; name: string; isActive: boolean }
    | null
  >(null);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["subjects"] });
  };

  const subjectMutation = useMutation({
    mutationFn: (values: SubjectValues & { id?: string }) => upsertSubject({
      id: values.id,
      name: values.name,
      code: values.code.toUpperCase(),
      shortName: values.shortName,
      description: values.description,
      isActive: values.isActive,
    }),
    onSuccess: async () => {
      toast.success("Subject saved.");
      setSubjectModal({ open: false });
      await invalidate();
    },
  });

  const assignmentMutation = useMutation({
    mutationFn: (values: AssignmentValues & { id?: string }) => upsertSubjectAssignment({
      id: values.id,
      academicYearId: selectedYearId,
      subjectId: values.subjectId,
      teacherId: values.teacherId,
      classId: values.classId,
      sectionId: values.sectionId || null,
      isActive: values.isActive,
    }),
    onSuccess: async () => {
      toast.success("Teacher assignment saved.");
      setAssignmentModal({ open: false });
      await invalidate();
    },
  });

  const statusMutation = useMutation({
    mutationFn: async () => {
      if (!statusTarget) return;
      if (statusTarget.type === "subject") {
        await setSubjectActive(statusTarget.id, !statusTarget.isActive);
      } else {
        await setSubjectAssignmentActive(statusTarget.id, !statusTarget.isActive);
      }
    },
    onSuccess: async () => {
      toast.success(statusTarget?.isActive ? "Record deactivated." : "Record activated.");
      setStatusTarget(null);
      await invalidate();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteTarget) return;
      if (deleteTarget.type === "subject") await deleteSubject(deleteTarget.id);
      else await deleteSubjectAssignment(deleteTarget.id);
    },
    onSuccess: async () => {
      toast.success("Record deleted.");
      setDeleteTarget(null);
      await invalidate();
    },
  });

  const filteredSubjects = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (subjects.data ?? []).filter((row) =>
      !term || `${row.name} ${row.code} ${row.shortName ?? ""}`.toLowerCase().includes(term),
    );
  }, [subjects.data, search]);

  const filteredAssignments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (assignments.data ?? []).filter((row) =>
      !term || `${row.subjectName} ${row.subjectCode} ${row.teacherName} ${row.className} ${row.sectionName ?? ""}`
        .toLowerCase().includes(term),
    );
  }, [assignments.data, search]);

  const paged = <T,>(rows: T[]) => rows.slice((page - 1) * pageSize, page * pageSize);

  const subjectColumns: Column<SubjectRow>[] = [
    { key: "subject", header: "Subject", cell: (row) => (
      <button type="button" className="text-left" onClick={() => setSubjectModal({ open: true, row })}>
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-slate-500">{row.code}{row.shortName ? ` · ${row.shortName}` : ""}</span>
      </button>) },
    { key: "description", header: "Description", hideOnMobile: true, cell: (row) => row.description || "—" },
    { key: "status", header: "Status", cell: (row) => (
      <div className="flex flex-wrap items-center gap-1">
        <Badge tone={row.isActive ? "success" : "danger"}>{row.isActive ? "Active" : "Inactive"}</Badge>
        <Button size="sm" variant="secondary" onClick={() => setSubjectModal({ open: true, row })}>Edit</Button>
        <Button size="sm" variant={row.isActive ? "secondary" : "primary"}
          onClick={() => setStatusTarget({ type: "subject", id: row.id, name: row.name, isActive: row.isActive })}>
          {row.isActive ? "Deactivate" : "Activate"}
        </Button>
      </div>) },
  ];

  const assignmentColumns: Column<SubjectAssignmentRow>[] = [
    { key: "subject", header: "Subject", cell: (row) => (
      <button type="button" className="text-left" onClick={() => setAssignmentModal({ open: true, row })}>
        <span className="block font-medium">{row.subjectName}</span>
        <span className="text-xs text-slate-500">{row.subjectCode}</span>
      </button>) },
    { key: "teacher", header: "Teacher", cell: (row) => row.teacherName },
    { key: "scope", header: "Scope", hideOnMobile: true,
      cell: (row) => row.sectionName ? `${row.className} - ${row.sectionName}` : `${row.className} · All sections` },
    { key: "status", header: "Status", cell: (row) => (
      <div className="flex flex-wrap items-center gap-1">
        <Badge tone={row.isActive ? "success" : "danger"}>{row.isActive ? "Active" : "Inactive"}</Badge>
        <Button size="sm" variant="secondary" onClick={() => setAssignmentModal({ open: true, row })}>Edit</Button>
        <Button size="sm" variant={row.isActive ? "secondary" : "primary"}
          onClick={() => setStatusTarget({ type: "assignment", id: row.id, name: `${row.subjectName} - ${row.teacherName}`, isActive: row.isActive })}>
          {row.isActive ? "Deactivate" : "Activate"}
        </Button>
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Subjects & Assignments" description="Manage subjects and assign teachers to classes or sections." />
      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {([
          ["subjects", "Subjects"],
          ["assignments", "Teacher assignments"],
        ] as [Tab, string][]).map(([key, label]) => (
          <button key={key} type="button" onClick={() => { setTab(key); setSearch(""); setPage(1); }}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === key ? "border-brand-600 text-brand-700 dark:text-brand-100" : "border-transparent text-slate-500"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "subjects" && (
        <>
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <SearchInput initial={search} onSearch={(value) => { setSearch(value); setPage(1); }} placeholder="Search subjects or codes" />
            </div>
            <Button onClick={() => setSubjectModal({ open: true })}>Add subject</Button>
          </div>
          <DataTable caption="Subjects" columns={subjectColumns} rows={paged(filteredSubjects)} getRowId={(row) => row.id}
            isLoading={subjects.isLoading} isFetching={subjects.isFetching} error={subjects.error}
            onRetry={() => void subjects.refetch()} emptyTitle="No subjects" emptyDescription="Create the first subject."
            page={page} pageSize={pageSize} total={filteredSubjects.length}
            onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </>
      )}

      {tab === "assignments" && (
        <>
          <div className="mb-3 grid gap-3 sm:grid-cols-[16rem_1fr_auto]">
            <SelectField label="Academic year" value={selectedYearId}
              onChange={(event) => { setYearId(event.target.value); setPage(1); }}>
              {(years.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
            </SelectField>
            <SearchInput initial={search} onSearch={(value) => { setSearch(value); setPage(1); }} placeholder="Search teacher, subject or class" />
            <Button className="sm:self-end" disabled={!selectedYearId}
              onClick={() => setAssignmentModal({ open: true })}>Add assignment</Button>
          </div>
          <DataTable caption="Teacher subject assignments" columns={assignmentColumns} rows={paged(filteredAssignments)}
            getRowId={(row) => row.id} isLoading={assignments.isLoading} isFetching={assignments.isFetching}
            error={assignments.error} onRetry={() => void assignments.refetch()}
            emptyTitle="No assignments" emptyDescription="Assign a teacher to a subject and class."
            page={page} pageSize={pageSize} total={filteredAssignments.length}
            onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </>
      )}

      {subjectModal.open && (
        <SubjectFormModal open row={subjectModal.row} onClose={() => setSubjectModal({ open: false })}
          onSubmit={async (values) => subjectMutation.mutateAsync({ ...values, id: subjectModal.row?.id })}
          onDelete={subjectModal.row ? () => setDeleteTarget({ type: "subject", id: subjectModal.row!.id, name: subjectModal.row!.name }) : undefined} />
      )}
      {assignmentModal.open && (
        <AssignmentFormModal open row={assignmentModal.row} yearId={selectedYearId}
          subjects={subjects.data ?? []} teachers={teachers.data ?? []}
          classes={scope.data?.classes ?? []} sections={scope.data?.sections ?? []}
          onClose={() => setAssignmentModal({ open: false })}
          onSubmit={async (values) => assignmentMutation.mutateAsync({ ...values, id: assignmentModal.row?.id })}
          onDelete={assignmentModal.row ? () =>
            setDeleteTarget({ type: "assignment", id: assignmentModal.row!.id, name: `${assignmentModal.row!.subjectName} assignment` })
            : undefined} />
      )}
      {deleteTarget && (
        <ConfirmDialog open title={`Delete ${deleteTarget.name}?`}
          description="Deletion may fail if this record is referenced by other school data."
          confirmLabel="Delete" destructive onCancel={() => setDeleteTarget(null)}
          onConfirm={() => deleteMutation.mutateAsync()} />
      )}
      {statusTarget && (
        <ConfirmDialog open
          title={`${statusTarget.isActive ? "Deactivate" : "Activate"} ${statusTarget.name}?`}
          description={statusTarget.isActive
            ? "This record will remain saved in Admin and become inactive."
            : "This record will become active again without losing existing data."}
          confirmLabel={statusTarget.isActive ? "Deactivate" : "Activate"}
          destructive={statusTarget.isActive} onCancel={() => setStatusTarget(null)}
          onConfirm={() => statusMutation.mutateAsync()} />
      )}
    </>
  );
}

function SubjectFormModal({
  open, row, onClose, onSubmit, onDelete,
}: {
  open: boolean;
  row?: SubjectRow;
  onClose: () => void;
  onSubmit: (values: SubjectValues) => Promise<void>;
  onDelete?: () => void;
}) {
  const form = useForm<SubjectValues>({
    resolver: zodResolver(subjectSchema),
    defaultValues: row ? {
      name: row.name,
      code: row.code,
      shortName: row.shortName ?? "",
      description: row.description ?? "",
      isActive: row.isActive,
    } : {
      name: "",
      code: "",
      shortName: "",
      description: "",
      isActive: true,
    },
  });
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setServerError(toUserMessage(error));
    }
  });
  return (
    <Modal open={open} onClose={onClose} title={row ? "Edit subject" : "Add subject"} size="md"
      footer={<>
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <span className="flex-1" />
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={form.formState.isSubmitting}>Save</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <InputField label="Subject name" required placeholder="Mathematics"
          {...form.register("name")} error={form.formState.errors.name?.message} />
        <InputField label="Subject code" required placeholder="MATH"
          {...form.register("code")} error={form.formState.errors.code?.message} />
        <InputField label="Short name" placeholder="Math"
          {...form.register("shortName")} error={form.formState.errors.shortName?.message} />
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" {...form.register("isActive")} /> Active
        </label>
        <div className="sm:col-span-2">
          <TextareaField label="Description" placeholder="Optional subject description"
            {...form.register("description")} error={form.formState.errors.description?.message} />
        </div>
      </div>
      {serverError && <p role="alert" className="mt-3 text-sm text-red-600">{serverError}</p>}
    </Modal>
  );
}

function AssignmentFormModal({
  open, row, yearId, subjects, teachers, classes, sections, onClose, onSubmit, onDelete,
}: {
  open: boolean;
  row?: SubjectAssignmentRow;
  yearId: string;
  subjects: SubjectRow[];
  teachers: SubjectTeacherOption[];
  classes: SubjectClassOption[];
  sections: SubjectSectionOption[];
  onClose: () => void;
  onSubmit: (values: AssignmentValues) => Promise<void>;
  onDelete?: () => void;
}) {
  const form = useForm<AssignmentValues>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: row ? {
      subjectId: row.subjectId,
      teacherId: row.teacherId,
      classId: row.classId,
      sectionId: row.sectionId ?? "",
      isActive: row.isActive,
    } : {
      subjectId: "",
      teacherId: "",
      classId: "",
      sectionId: "",
      isActive: true,
    },
  });
  const [serverError, setServerError] = useState<string | null>(null);
  const selectedClassId = form.watch("classId");
  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (!yearId) throw new Error("Select an academic year first.");
      await onSubmit(values);
    } catch (error) {
      setServerError(toUserMessage(error));
    }
  });
  return (
    <Modal open={open} onClose={onClose} title={row ? "Edit teacher assignment" : "Add teacher assignment"} size="md"
      footer={<>
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <span className="flex-1" />
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={form.formState.isSubmitting}>Save</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Subject" required {...form.register("subjectId")}
          error={form.formState.errors.subjectId?.message}>
          <option value="">Select subject</option>
          {subjects.filter((subject) => subject.isActive).map((subject) => (
            <option key={subject.id} value={subject.id}>{subject.name} ({subject.code})</option>
          ))}
        </SelectField>
        <SelectField label="Teacher" required {...form.register("teacherId")}
          error={form.formState.errors.teacherId?.message}>
          <option value="">Select teacher</option>
          {teachers.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>{teacher.name} ({teacher.employeeNumber})</option>
          ))}
        </SelectField>
        <SelectField label="Class" required {...form.register("classId")}
          onChange={(event) => {
            form.setValue("classId", event.target.value);
            form.setValue("sectionId", "");
          }}
          error={form.formState.errors.classId?.message}>
          <option value="">Select class</option>
          {classes.map((schoolClass) => (
            <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
          ))}
        </SelectField>
        <SelectField label="Section (optional)" {...form.register("sectionId")}
          hint="Leave empty to assign the teacher to every section in this class.">
          <option value="">All sections</option>
          {sections.filter((section) => section.classId === selectedClassId).map((section) => (
            <option key={section.id} value={section.id}>{section.name}</option>
          ))}
        </SelectField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" {...form.register("isActive")} /> Active
        </label>
      </div>
      {serverError && <p role="alert" className="mt-3 text-sm text-red-600">{serverError}</p>}
    </Modal>
  );
}
