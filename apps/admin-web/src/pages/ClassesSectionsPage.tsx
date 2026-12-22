import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge, Button, ConfirmDialog, DataTable, InputField, Modal, PageHeader,
  SearchInput, SelectField, useToast,
} from "../components/ui";
import type { Column } from "../components/ui/DataTable";
import { toUserMessage } from "../lib/errors";
import {
  deleteAcademicYear, deleteClass, deleteSection, fetchAcademicYears, fetchClasses,
  fetchSections, fetchTeacherOptions, setAcademicYearActive, setClassActive,
  setCurrentAcademicYear, setSectionActive, upsertAcademicYear, upsertClass, upsertSection,
  type AcademicYear, type SchoolClass, type ClassSection,
} from "../lib/api/academics";

type Tab = "years" | "classes" | "sections";
type StatusTarget =
  | { type: "years"; id: string; name: string; isActive: boolean }
  | { type: "classes"; id: string; name: string; isActive: boolean }
  | { type: "sections"; id: string; name: string; isActive: boolean };

const yearSchema = z.object({
  name: z.string().trim().min(2).max(30),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  isCurrent: z.boolean(),
  isActive: z.boolean(),
}).refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after start date.", path: ["endDate"] });
type YearValues = z.infer<typeof yearSchema>;

const classSchema = z.object({
  academicYearId: z.string().uuid(),
  name: z.string().trim().min(1).max(30),
  gradeLevel: z.coerce.number().int().min(1).max(20).nullable(),
  displayOrder: z.coerce.number().int().min(0).max(999),
  isActive: z.boolean(),
});
type ClassValues = z.infer<typeof classSchema>;

const sectionSchema = z.object({
  classId: z.string().uuid(),
  name: z.string().trim().min(1).max(30),
  capacity: z.coerce.number().int().min(1).max(500),
  classTeacherId: z.string().optional(),
  isActive: z.boolean(),
});
type SectionValues = z.infer<typeof sectionSchema>;

export default function ClassesSectionsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("years");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const years = useQuery({ queryKey: ["academics", "years"], queryFn: fetchAcademicYears });
  const [selectedYearId, setSelectedYearId] = useState("");
  const yearId = selectedYearId || years.data?.find((year) => year.is_current)?.id || years.data?.[0]?.id || "";
  const classes = useQuery({ queryKey: ["academics", "classes", yearId], queryFn: () => fetchClasses(yearId), enabled: !!yearId });
  const [selectedClassId, setSelectedClassId] = useState("");
  const classId = selectedClassId || classes.data?.[0]?.id || "";
  const sections = useQuery({ queryKey: ["academics", "sections", classId], queryFn: () => fetchSections(classId), enabled: !!classId });
  const teachers = useQuery({ queryKey: ["academics", "teachers"], queryFn: fetchTeacherOptions });

  const [yearModal, setYearModal] = useState<{ open: boolean; row?: AcademicYear }>({ open: false });
  const [classModal, setClassModal] = useState<{ open: boolean; row?: SchoolClass }>({ open: false });
  const [sectionModal, setSectionModal] = useState<{ open: boolean; row?: ClassSection }>({ open: false });
  const [deleteTarget, setDeleteTarget] = useState<{ type: Tab; id: string; name: string } | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["academics"] });
  };

  const yearMutation = useMutation({
    mutationFn: (values: YearValues & { id?: string }) => upsertAcademicYear({
      id: values.id, name: values.name, startDate: values.startDate, endDate: values.endDate,
      isCurrent: values.isCurrent, isActive: values.isActive,
    }),
    onSuccess: async () => { toast.success("Academic year saved."); setYearModal({ open: false }); await invalidate(); },
  });
  const classMutation = useMutation({
    mutationFn: (values: ClassValues & { id?: string }) => upsertClass({
      id: values.id, academicYearId: values.academicYearId, name: values.name,
      gradeLevel: values.gradeLevel, displayOrder: values.displayOrder, isActive: values.isActive,
    }),
    onSuccess: async () => { toast.success("Class saved."); setClassModal({ open: false }); await invalidate(); },
  });
  const sectionMutation = useMutation({
    mutationFn: (values: SectionValues & { id?: string }) => upsertSection({
      id: values.id, classId: values.classId, name: values.name, capacity: values.capacity,
      classTeacherId: values.classTeacherId || null, isActive: values.isActive,
    }),
    onSuccess: async () => { toast.success("Section saved."); setSectionModal({ open: false }); await invalidate(); },
  });
  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteTarget) return;
      if (deleteTarget.type === "years") await deleteAcademicYear(deleteTarget.id);
      if (deleteTarget.type === "classes") await deleteClass(deleteTarget.id);
      if (deleteTarget.type === "sections") await deleteSection(deleteTarget.id);
    },
    onSuccess: async () => { toast.success("Record deleted."); setDeleteTarget(null); await invalidate(); },
  });
  const statusMutation = useMutation({
    mutationFn: async () => {
      if (!statusTarget) return;
      if (statusTarget.type === "years") await setAcademicYearActive(statusTarget.id, !statusTarget.isActive);
      if (statusTarget.type === "classes") await setClassActive(statusTarget.id, !statusTarget.isActive);
      if (statusTarget.type === "sections") await setSectionActive(statusTarget.id, !statusTarget.isActive);
    },
    onSuccess: async () => {
      const next = statusTarget?.isActive ? "deactivated" : "activated";
      toast.success(`Record ${next}.`);
      setStatusTarget(null);
      await invalidate();
    },
  });
  const currentYearMutation = useMutation({
    mutationFn: (id: string) => setCurrentAcademicYear(id),
    onSuccess: async () => {
      toast.success("Current academic year updated.");
      await invalidate();
    },
  });

  const filteredYears = useMemo(() => (years.data ?? []).filter((row) =>
    `${row.name} ${row.start_date} ${row.end_date}`.toLowerCase().includes(search.toLowerCase())), [years.data, search]);
  const filteredClasses = useMemo(() => (classes.data ?? []).filter((row) =>
    row.name.toLowerCase().includes(search.toLowerCase())), [classes.data, search]);
  const filteredSections = useMemo(() => (sections.data ?? []).filter((row) =>
    `${row.name} ${row.classTeacherName ?? ""}`.toLowerCase().includes(search.toLowerCase())), [sections.data, search]);

  const paged = <T,>(rows: T[]) => rows.slice((page - 1) * pageSize, page * pageSize);

  const yearColumns: Column<AcademicYear>[] = [
    { key: "name", header: "Academic year", sortKey: "name", cell: (row) => (
      <button type="button" className="text-left" onClick={() => setYearModal({ open: true, row })}>
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-slate-500">{row.start_date} to {row.end_date}</span>
      </button>) },
    { key: "current", header: "Status", cell: (row) => (
      <div className="flex flex-wrap items-center gap-1">
        {row.is_current && <Badge tone="success">Current</Badge>}
        <Badge tone={row.is_active ? "success" : "danger"}>{row.is_active ? "Active" : "Inactive"}</Badge>
        {!row.is_current && row.is_active && (
          <Button size="sm" variant="secondary" onClick={() => void currentYearMutation.mutateAsync(row.id)}>
            Set current
          </Button>
        )}
        <Button
          size="sm"
          variant={row.is_active ? "secondary" : "primary"}
          onClick={() => setStatusTarget({ type: "years", id: row.id, name: row.name, isActive: row.is_active })}
        >
          {row.is_active ? "Deactivate" : "Activate"}
        </Button>
      </div>) },
  ];
  const classColumns: Column<SchoolClass>[] = [
    { key: "name", header: "Class", cell: (row) => (
      <button type="button" className="text-left" onClick={() => setClassModal({ open: true, row })}>
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-slate-500">{row.sectionCount} section(s)</span>
      </button>) },
    { key: "grade", header: "Grade", hideOnMobile: true, cell: (row) => row.grade_level ?? "—" },
    { key: "status", header: "Status", cell: (row) => (
      <div className="flex flex-wrap items-center gap-1">
        <Badge tone={row.is_active ? "success" : "danger"}>{row.is_active ? "Active" : "Inactive"}</Badge>
        <Button
          size="sm"
          variant={row.is_active ? "secondary" : "primary"}
          onClick={() => setClassModal({ open: true, row })}
        >
          Edit
        </Button>
        <Button
          size="sm"
          variant={row.is_active ? "secondary" : "primary"}
          onClick={() => setStatusTarget({ type: "classes", id: row.id, name: row.name, isActive: row.is_active })}
        >
          {row.is_active ? "Deactivate" : "Activate"}
        </Button>
      </div>) },
  ];
  const sectionColumns: Column<ClassSection>[] = [
    { key: "name", header: "Section", cell: (row) => (
      <button type="button" className="text-left" onClick={() => setSectionModal({ open: true, row })}>
        <span className="block font-medium">{row.className} - {row.name}</span>
        <span className="text-xs text-slate-500">{row.classTeacherName ?? "No class teacher"}</span>
      </button>) },
    { key: "students", header: "Students", cell: (row) => `${row.studentCount} / ${row.capacity}` },
    { key: "status", header: "Status", cell: (row) => (
      <div className="flex flex-wrap items-center gap-1">
        {row.studentCount >= row.capacity && <Badge tone="warning">Full</Badge>}
        <Badge tone={row.is_active ? "success" : "danger"}>{row.is_active ? "Active" : "Inactive"}</Badge>
        <Button
          size="sm"
          variant={row.is_active ? "secondary" : "primary"}
          onClick={() => setStatusTarget({ type: "sections", id: row.id, name: `${row.className} - ${row.name}`, isActive: row.is_active })}
        >
          {row.is_active ? "Deactivate" : "Activate"}
        </Button>
      </div>) },
  ];

  const tabReset = (next: Tab) => { setTab(next); setSearch(""); setPage(1); };

  return (
    <>
      <PageHeader title="Classes & Sections" description="Manage academic years, classes, sections, capacity and class teachers." />
      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {([
          ["years", "Academic years"], ["classes", "Classes"], ["sections", "Sections"],
        ] as [Tab, string][]).map(([key, label]) => (
          <button key={key} type="button" onClick={() => tabReset(key)}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === key ? "border-brand-600 text-brand-700 dark:text-brand-100" : "border-transparent text-slate-500"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "years" && (
        <>
          <Toolbar search={search} onSearch={(v) => { setSearch(v); setPage(1); }} actionLabel="Add academic year" onAction={() => setYearModal({ open: true })} />
          <DataTable caption="Academic years" columns={yearColumns} rows={paged(filteredYears)} getRowId={(row) => row.id}
            isLoading={years.isLoading} isFetching={years.isFetching} error={years.error} onRetry={() => void years.refetch()}
            emptyTitle="No academic years" emptyDescription="Create the first academic year to begin class setup."
            page={page} pageSize={pageSize} total={filteredYears.length} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </>
      )}

      {tab === "classes" && (
        <>
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-72">
              <SelectField label="Academic year" value={yearId} onChange={(e) => { setSelectedYearId(e.target.value); setSelectedClassId(""); setPage(1); }}>
                {(years.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
              </SelectField>
            </div>
            <div className="flex-1"><SearchInput initial={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder="Search classes" /></div>
            <Button onClick={() => setClassModal({ open: true })} disabled={!yearId}>Add class</Button>
          </div>
          <DataTable caption="School classes" columns={classColumns} rows={paged(filteredClasses)} getRowId={(row) => row.id}
            isLoading={classes.isLoading} isFetching={classes.isFetching} error={classes.error} onRetry={() => void classes.refetch()}
            emptyTitle="No classes" emptyDescription="Add a class for the selected academic year."
            page={page} pageSize={pageSize} total={filteredClasses.length} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </>
      )}

      {tab === "sections" && (
        <>
          <div className="mb-3 grid gap-3 sm:grid-cols-[minmax(10rem,16rem)_minmax(10rem,16rem)_1fr_auto]">
            <SelectField label="Academic year" value={yearId} onChange={(e) => { setSelectedYearId(e.target.value); setSelectedClassId(""); setPage(1); }}>
              {(years.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
            </SelectField>
            <SelectField label="Class" value={classId} onChange={(e) => { setSelectedClassId(e.target.value); setPage(1); }}>
              {(classes.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </SelectField>
            <SearchInput initial={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder="Search sections or teachers" />
            <Button className="sm:self-end" onClick={() => setSectionModal({ open: true })} disabled={!classId}>Add section</Button>
          </div>
          <DataTable caption="Class sections" columns={sectionColumns} rows={paged(filteredSections)} getRowId={(row) => row.id}
            isLoading={sections.isLoading} isFetching={sections.isFetching} error={sections.error} onRetry={() => void sections.refetch()}
            emptyTitle="No sections" emptyDescription="Add a section for the selected class."
            page={page} pageSize={pageSize} total={filteredSections.length} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </>
      )}

      {yearModal.open && (
        <YearFormModal open row={yearModal.row} onClose={() => setYearModal({ open: false })}
          onSubmit={async (values) => { await yearMutation.mutateAsync({ ...values, id: yearModal.row?.id }); }}
          onDelete={yearModal.row ? () => setDeleteTarget({ type: "years", id: yearModal.row!.id, name: yearModal.row!.name }) : undefined} />
      )}
      {classModal.open && (
        <ClassFormModal open row={classModal.row} yearId={yearId} years={years.data ?? []} onClose={() => setClassModal({ open: false })}
          onSubmit={async (values) => { await classMutation.mutateAsync({ ...values, id: classModal.row?.id }); }}
          onDelete={classModal.row ? () => setDeleteTarget({ type: "classes", id: classModal.row!.id, name: classModal.row!.name }) : undefined} />
      )}
      {sectionModal.open && (
        <SectionFormModal open row={sectionModal.row} classId={classId} classes={classes.data ?? []} teachers={teachers.data ?? []}
          onClose={() => setSectionModal({ open: false })}
          onSubmit={async (values) => { await sectionMutation.mutateAsync({ ...values, id: sectionModal.row?.id }); }}
          onDelete={sectionModal.row ? () => setDeleteTarget({ type: "sections", id: sectionModal.row!.id, name: sectionModal.row!.name }) : undefined} />
      )}
      {deleteTarget && (
        <ConfirmDialog open title={`Delete ${deleteTarget.name}?`}
          description="This action may fail if the record is linked to classes, sections or student history."
          confirmLabel="Delete" destructive onCancel={() => setDeleteTarget(null)}
          onConfirm={() => deleteMutation.mutateAsync()} />
      )}
      {statusTarget && (
        <ConfirmDialog
          open
          title={`${statusTarget.isActive ? "Deactivate" : "Activate"} ${statusTarget.name}?`}
          description={statusTarget.isActive
            ? "This record will be hidden from teachers and students. It will remain saved in the Admin panel."
            : "This record will become active and visible again. Its existing data will be preserved."}
          confirmLabel={statusTarget.isActive ? "Deactivate" : "Activate"}
          destructive={statusTarget.isActive}
          onCancel={() => setStatusTarget(null)}
          onConfirm={() => statusMutation.mutateAsync()}
        />
      )}
    </>
  );
}

function Toolbar({ search, onSearch, actionLabel, onAction }: { search: string; onSearch: (v: string) => void; actionLabel: string; onAction: () => void }) {
  return (
    <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1"><SearchInput initial={search} onSearch={onSearch} placeholder="Search academic years" /></div>
      <Button onClick={onAction}>{actionLabel}</Button>
    </div>
  );
}

function YearFormModal({ open, row, onClose, onSubmit, onDelete }: {
  open: boolean; row?: AcademicYear; onClose: () => void; onSubmit: (values: YearValues) => Promise<void>; onDelete?: () => void;
}) {
  const form = useForm<YearValues>({
    resolver: zodResolver(yearSchema),
    defaultValues: row ? {
      name: row.name, startDate: row.start_date, endDate: row.end_date,
      isCurrent: row.is_current, isActive: row.is_active,
    } : { name: "", startDate: "", endDate: "", isCurrent: false, isActive: true },
  });
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try { await onSubmit(values); } catch (error) { setServerError(toUserMessage(error)); }
  });
  return (
    <Modal open={open} onClose={onClose} title={row ? "Edit academic year" : "Add academic year"} size="md"
      footer={<>
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <span className="flex-1" />
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={form.formState.isSubmitting}>Save</Button>
      </>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
        <div className="sm:col-span-2"><InputField label="Academic year name" required placeholder="2026-2027"
          {...form.register("name")} error={form.formState.errors.name?.message} /></div>
        <InputField label="Start date" type="date" required {...form.register("startDate")} error={form.formState.errors.startDate?.message} />
        <InputField label="End date" type="date" required {...form.register("endDate")} error={form.formState.errors.endDate?.message} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register("isCurrent")} /> Set as current year</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register("isActive")} /> Active</label>
      </form>
      {serverError && <p role="alert" className="mt-3 text-sm text-red-600">{serverError}</p>}
    </Modal>
  );
}

function ClassFormModal({ open, row, yearId, years, onClose, onSubmit, onDelete }: {
  open: boolean; row?: SchoolClass; yearId: string; years: AcademicYear[];
  onClose: () => void; onSubmit: (values: ClassValues) => Promise<void>; onDelete?: () => void;
}) {
  const form = useForm<ClassValues>({
    resolver: zodResolver(classSchema),
    defaultValues: row ? {
      academicYearId: row.academic_year_id, name: row.name,
      gradeLevel: row.grade_level, displayOrder: row.display_order, isActive: row.is_active,
    } : { academicYearId: yearId, name: "", gradeLevel: null, displayOrder: 0, isActive: true },
  });
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try { await onSubmit(values); } catch (error) { setServerError(toUserMessage(error)); }
  });
  return (
    <Modal open={open} onClose={onClose} title={row ? "Edit class" : "Add class"} size="md"
      footer={<>
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <span className="flex-1" /><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={form.formState.isSubmitting}>Save</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Academic year" required {...form.register("academicYearId")} error={form.formState.errors.academicYearId?.message}>
          {years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
        </SelectField>
        <InputField label="Class name" required placeholder="Class 2" {...form.register("name")} error={form.formState.errors.name?.message} />
        <InputField label="Grade level" type="number" min={1} max={20} {...form.register("gradeLevel", { setValueAs: (v) => v === "" ? null : Number(v) })} error={form.formState.errors.gradeLevel?.message} />
        <InputField label="Display order" type="number" min={0} {...form.register("displayOrder", { valueAsNumber: true })} error={form.formState.errors.displayOrder?.message} />
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" {...form.register("isActive")} /> Active</label>
      </div>
      {serverError && <p role="alert" className="mt-3 text-sm text-red-600">{serverError}</p>}
    </Modal>
  );
}

function SectionFormModal({ open, row, classId, classes, teachers, onClose, onSubmit, onDelete }: {
  open: boolean; row?: ClassSection; classId: string; classes: SchoolClass[];
  teachers: { id: string; name: string; employeeNumber: string }[];
  onClose: () => void; onSubmit: (values: SectionValues) => Promise<void>; onDelete?: () => void;
}) {
  const form = useForm<SectionValues>({
    resolver: zodResolver(sectionSchema),
    defaultValues: row ? {
      classId: row.class_id, name: row.name, capacity: row.capacity,
      classTeacherId: row.class_teacher_id ?? "", isActive: row.is_active,
    } : { classId, name: "", capacity: 40, classTeacherId: "", isActive: true },
  });
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (values) => {
    setServerError(null);
    try { await onSubmit(values); } catch (error) { setServerError(toUserMessage(error)); }
  });
  return (
    <Modal open={open} onClose={onClose} title={row ? "Edit section" : "Add section"} size="md"
      footer={<>
        {onDelete && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <span className="flex-1" /><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} loading={form.formState.isSubmitting}>Save</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Class" required {...form.register("classId")} error={form.formState.errors.classId?.message}>
          {classes.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </SelectField>
        <InputField label="Section name" required placeholder="A" {...form.register("name")} error={form.formState.errors.name?.message} />
        <InputField label="Capacity" type="number" min={1} max={500} required {...form.register("capacity", { valueAsNumber: true })} error={form.formState.errors.capacity?.message} />
        <SelectField label="Class teacher" {...form.register("classTeacherId")}>
          <option value="">No class teacher</option>
          {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name} ({teacher.employeeNumber})</option>)}
        </SelectField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" {...form.register("isActive")} /> Active</label>
      </div>
      {serverError && <p role="alert" className="mt-3 text-sm text-red-600">{serverError}</p>}
    </Modal>
  );
}

