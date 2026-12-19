import { useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge, Button, ConfirmDialog, DataTable, InputField, Modal, PageHeader,
  SearchInput, SelectField, useToast,
} from "../components/ui";
import type { Column, SortState } from "../components/ui/DataTable";
import { DEFAULT_PAGE_SIZE } from "../lib/pagination";
import { qk } from "../lib/queryClient";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { toUserMessage } from "../lib/errors";
import {
  createTeacher, fetchTeachers, setTeacherActive, updateTeacher,
  type TeacherActiveFilter, type TeacherPendingFilter, type TeacherRow, type TeacherSortKey,
} from "../lib/api/teachers";

interface FormValues {
  fullName: string;
  email: string;
  phone: string;
  employeeNumber: string;
  qualification: string;
}

const emptyForm: FormValues = { fullName: "", email: "", phone: "", employeeNumber: "", qualification: "" };

export default function TeachersPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [activeFilter, setActiveFilter] = useState<TeacherActiveFilter>("all");
  const [pendingFilter, setPendingFilter] = useState<TeacherPendingFilter>("all");
  const [qualificationFilter, setQualificationFilter] = useState("");
  const debouncedQualification = useDebouncedValue(qualificationFilter);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [sort, setSort] = useState<SortState>({ key: "full_name", dir: "asc" });
  const [createOpen, setCreateOpen] = useState(false);
  const [editRow, setEditRow] = useState<TeacherRow | null>(null);
  const [statusRow, setStatusRow] = useState<TeacherRow | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);

  const filters = {
    search: debouncedSearch,
    active: activeFilter,
    pending: pendingFilter,
    qualification: debouncedQualification,
    page,
    pageSize,
    sortKey: sort.key as TeacherSortKey,
    sortDir: sort.dir,
  };
  const teachers = useQuery({
    queryKey: qk.teachers.list(filters),
    queryFn: () => fetchTeachers(filters),
  });

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: qk.teachers.all });
    await qc.invalidateQueries({ queryKey: qk.overview.counts() });
  };

  const statusMutation = useMutation({
    mutationFn: (row: TeacherRow) => setTeacherActive(row.userId, !row.isActive),
    onSuccess: async () => {
      toast.success(statusRow?.isActive ? "Teacher account deactivated." : "Teacher account activated.");
      setStatusRow(null);
      setEditRow(null);
      await invalidate();
    },
  });

  const sortChange = (next: SortState) => { setSort(next); setPage(1); };
  const columns: Column<TeacherRow>[] = [
    { key: "name", header: "Teacher", sortKey: "full_name", cell: (r) => (
      <button type="button" className="text-left" onClick={() => setEditRow(r)}>
        <span className="block font-medium text-slate-900 dark:text-white">{r.fullName}</span>
        <span className="text-xs text-slate-500">{r.email ?? "No email"}</span>
      </button>) },
    { key: "employee", header: "Employee no.", sortKey: "employee_number", hideOnMobile: true, cell: (r) => r.employeeNumber },
    { key: "qualification", header: "Qualification", hideOnMobile: true, cell: (r) => r.qualification || "—" },
    { key: "status", header: "Status", cell: (r) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={r.isActive ? "success" : "danger"}>{r.isActive ? "Active" : "Inactive"}</Badge>
        {r.mustChangePassword && <Badge tone="warning">First login pending</Badge>}
      </div>) },
  ];

  return (
    <>
      <PageHeader title="Teachers" description="Create accounts, manage teacher profiles and control account access." />
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-end">
        <div className="flex-1"><SearchInput initial={search} onSearch={(v) => { setSearch(v); setPage(1); }} placeholder="Search name, email, phone or employee no." /></div>
        <SelectField label="Account" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value as TeacherActiveFilter); setPage(1); }}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </SelectField>
        <SelectField label="First login" value={pendingFilter} onChange={(e) => { setPendingFilter(e.target.value as TeacherPendingFilter); setPage(1); }}>
          <option value="all">Any state</option><option value="pending">Pending</option><option value="complete">Complete</option>
        </SelectField>
        <InputField label="Qualification" value={qualificationFilter} onChange={(e) => { setQualificationFilter(e.target.value); setPage(1); }} placeholder="Filter" />
        <Button onClick={() => setCreateOpen(true)}>Add teacher</Button>
      </div>

      <DataTable
        caption="Teacher accounts"
        columns={columns}
        rows={teachers.data?.rows}
        isLoading={teachers.isLoading}
        isFetching={teachers.isFetching}
        error={teachers.error}
        onRetry={() => void teachers.refetch()}
        sort={sort}
        onSortChange={sortChange}
        page={page}
        pageSize={pageSize}
        total={teachers.data?.total ?? 0}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        emptyTitle="No teachers found"
        emptyDescription="Create a teacher or change the current filters."
        getRowId={(r) => r.userId}
        onRowClick={setEditRow}
      />

      <TeacherFormModal
        open={createOpen}
        title="Add teacher"
        initial={emptyForm}
        submitLabel="Create teacher"
        onClose={() => setCreateOpen(false)}
        onSubmit={async (values) => {
          const result = await createTeacher({
            role: "teacher",
            full_name: values.fullName.trim(),
            email: values.email.trim().toLowerCase(),
            phone: values.phone.trim() || null,
            employee_number: values.employeeNumber.trim(),
            qualification: values.qualification.trim() || null,
          });
          setCreateOpen(false);
          setCreated({ name: values.fullName.trim(), email: result.login_identifier, password: result.temporary_password });
          await invalidate();
        }}
      />

      {editRow && (
        <TeacherFormModal
          open
          title="Teacher profile"
          initial={{
            fullName: editRow.fullName,
            email: editRow.email ?? "",
            phone: editRow.phone ?? "",
            employeeNumber: editRow.employeeNumber,
            qualification: editRow.qualification ?? "",
          }}
          submitLabel="Save changes"
          onClose={() => setEditRow(null)}
          onSubmit={async (values) => {
            await updateTeacher({
              user_id: editRow.userId,
              full_name: values.fullName.trim(),
              email: values.email.trim().toLowerCase(),
              phone: values.phone.trim() || null,
              employee_number: values.employeeNumber.trim(),
              qualification: values.qualification.trim() || null,
            });
            toast.success("Teacher profile updated.");
            setEditRow(null);
            await invalidate();
          }}
          extraFooter={(
            <Button
              variant={editRow.isActive ? "danger" : "secondary"}
              onClick={() => setStatusRow(editRow)}
            >{editRow.isActive ? "Deactivate" : "Activate"} account</Button>
          )}
        />
      )}

      {statusRow && (
        <ConfirmDialog
          open
          title={statusRow.isActive ? "Deactivate teacher?" : "Activate teacher?"}
          description={statusRow.isActive
            ? `${statusRow.fullName} will be signed out and will not be able to sign in until reactivated.`
            : `${statusRow.fullName} will be able to sign in again.`}
          confirmLabel={statusRow.isActive ? "Deactivate" : "Activate"}
          destructive={statusRow.isActive}
          onCancel={() => setStatusRow(null)}
          onConfirm={() => statusMutation.mutateAsync(statusRow)}
        />
      )}

      {created && (
        <Modal open title="Teacher account created" onClose={() => setCreated(null)}
          footer={<><Button variant="secondary" onClick={() => setCreated(null)}>Close</Button></>}
        >
          <div className="grid gap-3 text-sm">
            <p><strong>{created.name}</strong> was created successfully.</p>
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-slate-900 dark:border-amber-700 dark:bg-amber-950 dark:text-white">
              <p><strong>Email</strong><br /><code>{created.email}</code></p>
              <p className="mt-2"><strong>Temporary password</strong><br /><code>{created.password}</code></p>
            </div>
            <p className="text-slate-500">Save this password now. It cannot be retrieved again.</p>
          </div>
        </Modal>
      )}
    </>
  );
}

function TeacherFormModal({
  open, title, initial, submitLabel, onClose, onSubmit, extraFooter,
}: {
  open: boolean; title: string; initial: FormValues; submitLabel: string;
  onClose: () => void; onSubmit: (values: FormValues) => Promise<void>;
  extraFooter?: ReactNode;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (key: keyof FormValues) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));
  const submit = async () => {
    setPending(true); setError(null);
    try {
      if (!values.fullName.trim()) throw new Error("Full name is required.");
      if (!values.email.trim()) throw new Error("Email is required.");
      if (!values.employeeNumber.trim()) throw new Error("Employee number is required.");
      await onSubmit(values);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Something went wrong." ? e.message : toUserMessage(e));
    } finally { setPending(false); }
  };
  return (
    <Modal open={open} onClose={() => { if (!pending) onClose(); }} title={title} size="lg" dismissible={!pending}
      footer={<>
        {extraFooter}
        <span className="flex-1" />
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button onClick={submit} loading={pending}>{submitLabel}</Button>
      </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <InputField label="Full name" required value={values.fullName} onChange={set("fullName")} data-autofocus />
        <InputField label="Email" type="email" required value={values.email} onChange={set("email")} />
        <InputField label="Phone" value={values.phone} onChange={set("phone")} />
        <InputField label="Employee number" required value={values.employeeNumber} onChange={set("employeeNumber")} />
        <div className="sm:col-span-2">
          <InputField label="Qualification" value={values.qualification} onChange={set("qualification")} placeholder="e.g. M.Ed., B.Sc." />
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </Modal>
  );
}
