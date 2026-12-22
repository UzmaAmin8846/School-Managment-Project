import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge, Button, ConfirmDialog, InputField, PageHeader, SearchInput,
  SelectField, useToast,
} from "../components/ui";
import {
  executeStudentShuffle, fetchAcademicYears, fetchTransferHistory,
  fetchTransferSections, fetchTransferStudents, transferStudent,
  type ShuffleSectionOption, type TransferStudent,
} from "../lib/api/academics";
import { toUserMessage } from "../lib/errors";

type Tab = "individual" | "bulk" | "history";
type Distribution = "manual" | "equal" | "random";

export default function TransfersShufflePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("individual");
  const [search, setSearch] = useState("");

  const years = useQuery({ queryKey: ["academics", "years"], queryFn: fetchAcademicYears });
  const [yearId, setYearId] = useState("");
  const selectedYearId = yearId || years.data?.find((year) => year.is_current)?.id || years.data?.[0]?.id || "";

  const sections = useQuery({
    queryKey: ["transfers", "sections", selectedYearId],
    queryFn: () => fetchTransferSections(selectedYearId),
    enabled: !!selectedYearId,
  });
  const history = useQuery({
    queryKey: ["transfers", "history"],
    queryFn: () => fetchTransferHistory(100),
  });

  const [sourceSectionId, setSourceSectionId] = useState("");
  const students = useQuery({
    queryKey: ["transfers", "students", selectedYearId, sourceSectionId],
    queryFn: () => fetchTransferStudents(selectedYearId, sourceSectionId || undefined),
    enabled: !!selectedYearId,
  });

  const [studentId, setStudentId] = useState("");
  const [destinationSectionId, setDestinationSectionId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const individualMutation = useMutation({
    mutationFn: () => transferStudent({
      studentId,
      destinationSectionId,
      effectiveDate,
      reason,
    }),
    onSuccess: async () => {
      toast.success("Student transferred successfully.");
      setStudentId("");
      setDestinationSectionId("");
      setReason("");
      await qc.invalidateQueries({ queryKey: ["transfers"] });
      await qc.invalidateQueries({ queryKey: ["academics"] });
    },
  });

  const [distribution, setDistribution] = useState<Distribution>("equal");
  const [destinationIds, setDestinationIds] = useState<string[]>([]);
  const [manualAssignments, setManualAssignments] = useState<Record<string, string>>({});
  const [previewOpen, setPreviewOpen] = useState(false);

  const selectedSourceStudents = useMemo(() => {
    const rows = students.data ?? [];
    return search.trim()
      ? rows.filter((row) => `${row.fullName} ${row.rollNumber}`.toLowerCase().includes(search.toLowerCase()))
      : rows;
  }, [students.data, search]);

  const destinationSections = useMemo(
    () => (sections.data ?? []).filter((row) => destinationIds.includes(row.id)),
    [sections.data, destinationIds],
  );

  const previewAssignments = useMemo(() => {
    if (distribution === "manual") {
      return selectedSourceStudents.map((student) => ({
        student_id: student.studentId,
        section_id: manualAssignments[student.studentId] ?? "",
      })).filter((row) => !!row.section_id);
    }
    if (!destinationSections.length) return [];
    const rows = [...selectedSourceStudents];
    if (distribution === "random") {
      for (let i = rows.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rows[i], rows[j]] = [rows[j], rows[i]];
      }
    }
    const assigned = new Map<string, number>();
    return rows.map((student, index) => {
      const section = destinationSections[index % destinationSections.length];
      assigned.set(section.id, (assigned.get(section.id) ?? 0) + 1);
      return { student_id: student.studentId, section_id: section.id };
    });
  }, [distribution, selectedSourceStudents, destinationSections, manualAssignments]);

  const previewRows = useMemo(() => {
    const sectionMap = new Map((sections.data ?? []).map((row) => [row.id, row]));
    const studentMap = new Map((selectedSourceStudents).map((row) => [row.studentId, row]));
    return previewAssignments.map((assignment) => {
      const student = studentMap.get(assignment.student_id);
      const section = sectionMap.get(assignment.section_id);
      return {
        student,
        section,
        valid: !!student && !!section,
      };
    });
  }, [previewAssignments, selectedSourceStudents, sections.data]);

  const capacityValid = useMemo(() => {
    const counts = new Map<string, number>();
    for (const assignment of previewAssignments) {
      counts.set(assignment.section_id, (counts.get(assignment.section_id) ?? 0) + 1);
    }
    return destinationSections.every((section) =>
      section.studentCount + (counts.get(section.id) ?? 0) <= section.capacity,
    );
  }, [previewAssignments, destinationSections]);

  const shuffleMutation = useMutation({
    mutationFn: () => executeStudentShuffle({
      academicYearId: selectedYearId,
      distributionType: distribution,
      effectiveDate,
      reason,
      assignments: previewAssignments,
    }),
    onSuccess: async () => {
      toast.success("Student shuffle completed.");
      setPreviewOpen(false);
      setDestinationIds([]);
      setManualAssignments({});
      await qc.invalidateQueries({ queryKey: ["transfers"] });
      await qc.invalidateQueries({ queryKey: ["academics"] });
    },
  });

  const historyRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return history.data ?? [];
    return (history.data ?? []).filter((row) =>
      `${row.studentName} ${row.rollNumber} ${row.fromSectionName ?? ""} ${row.toSectionName} ${row.reason ?? ""}`
        .toLowerCase().includes(term),
    );
  }, [history.data, search]);

  return (
    <>
      <PageHeader title="Transfers & Shuffle" description="Move students between sections and perform audited bulk shuffling." />
      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {([
          ["individual", "Individual transfer"],
          ["bulk", "Bulk shuffle"],
          ["history", "Transfer history"],
        ] as [Tab, string][]).map(([key, label]) => (
          <button key={key} type="button" onClick={() => { setTab(key); setSearch(""); }}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === key ? "border-brand-600 text-brand-700 dark:text-brand-100" : "border-transparent text-slate-500"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mb-4 max-w-xs">
        <SelectField label="Academic year" value={selectedYearId} onChange={(event) => {
          setYearId(event.target.value);
          setSourceSectionId("");
          setStudentId("");
          setDestinationSectionId("");
          setDestinationIds([]);
        }}>
          {(years.data ?? []).map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
        </SelectField>
      </div>

      {tab === "individual" && (
        <IndividualTransfer
          sections={sections.data ?? []}
          students={(students.data ?? [])}
          sourceSectionId={sourceSectionId}
          setSourceSectionId={setSourceSectionId}
          studentId={studentId}
          setStudentId={setStudentId}
          destinationSectionId={destinationSectionId}
          setDestinationSectionId={setDestinationSectionId}
          effectiveDate={effectiveDate}
          setEffectiveDate={setEffectiveDate}
          reason={reason}
          setReason={setReason}
          loading={sections.isLoading || students.isLoading}
          pending={individualMutation.isPending}
          error={individualMutation.error}
          onSubmit={() => individualMutation.mutate()}
        />
      )}

      {tab === "bulk" && (
        <BulkShuffle
          sections={sections.data ?? []}
          students={selectedSourceStudents}
          sourceSectionId={sourceSectionId}
          setSourceSectionId={(value) => { setSourceSectionId(value); setManualAssignments({}); }}
          distribution={distribution}
          setDistribution={(value) => { setDistribution(value); setManualAssignments({}); }}
          destinationIds={destinationIds}
          setDestinationIds={setDestinationIds}
          manualAssignments={manualAssignments}
          setManualAssignments={setManualAssignments}
          search={search}
          setSearch={setSearch}
          effectiveDate={effectiveDate}
          setEffectiveDate={setEffectiveDate}
          reason={reason}
          setReason={setReason}
          previewRows={previewRows}
          capacityValid={capacityValid}
          pending={shuffleMutation.isPending}
          onPreview={() => setPreviewOpen(true)}
        />
      )}

      {tab === "history" && (
        <div className="grid gap-3">
          <div className="max-w-md">
            <SearchInput initial={search} onSearch={setSearch} placeholder="Search student, section or reason" />
          </div>
          {history.isLoading ? (
            <p className="text-sm text-slate-500">Loading transfer history…</p>
          ) : history.error ? (
            <p role="alert" className="text-sm text-red-600">{toUserMessage(history.error)}</p>
          ) : historyRows.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800">
              No transfer history found.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Transfer</th>
                    <th className="px-4 py-3">Effective date</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Batch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historyRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-4 py-3"><strong>{row.studentName}</strong><span className="block text-xs text-slate-500">{row.rollNumber}</span></td>
                      <td className="px-4 py-3">{row.fromSectionName ?? "Not enrolled"} → {row.toSectionName}</td>
                      <td className="px-4 py-3">{row.effectiveDate}</td>
                      <td className="px-4 py-3">{row.reason || "—"}</td>
                      <td className="px-4 py-3">{row.batchId ? "Shuffle" : "Individual"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {previewOpen && (
        <ConfirmDialog
          open
          title="Confirm student shuffle"
          description={
            previewAssignments.length === 0
              ? "No valid assignments are selected."
              : capacityValid
                ? `${previewAssignments.length} student(s) will be moved on ${effectiveDate}.`
                : "One or more destination sections exceed capacity. Adjust the distribution before confirming."
          }
          confirmLabel="Confirm shuffle"
          destructive={false}
          onCancel={() => setPreviewOpen(false)}
          onConfirm={() => {
            if (!capacityValid || previewAssignments.length === 0) return Promise.reject(new Error("Preview contains invalid or over-capacity assignments."));
            return shuffleMutation.mutateAsync().then(() => undefined);
          }}
        />
      )}
    </>
  );
}

function IndividualTransfer({
  sections, students, sourceSectionId, setSourceSectionId, studentId, setStudentId,
  destinationSectionId, setDestinationSectionId, effectiveDate, setEffectiveDate,
  reason, setReason, loading, pending, error, onSubmit,
}: {
  sections: ShuffleSectionOption[];
  students: TransferStudent[];
  sourceSectionId: string;
  setSourceSectionId: (value: string) => void;
  studentId: string;
  setStudentId: (value: string) => void;
  destinationSectionId: string;
  setDestinationSectionId: (value: string) => void;
  effectiveDate: string;
  setEffectiveDate: (value: string) => void;
  reason: string;
  setReason: (value: string) => void;
  loading: boolean;
  pending: boolean;
  error: unknown;
  onSubmit: () => void;
}) {
  const selectedStudent = students.find((row) => row.studentId === studentId);
  return (
    <div className="max-w-3xl rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-4 text-base font-semibold">Transfer one student</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Current section" value={sourceSectionId} onChange={(event) => {
          setSourceSectionId(event.target.value);
          setStudentId("");
          setDestinationSectionId("");
        }}>
          <option value="">All active sections</option>
          {sections.map((section) => (
            <option key={section.id} value={section.id}>{section.className} - {section.name}</option>
          ))}
        </SelectField>
        <SelectField label="Student" required value={studentId} onChange={(event) => setStudentId(event.target.value)} disabled={loading}>
          <option value="">Select student</option>
          {students.map((student) => (
            <option key={student.studentId} value={student.studentId}>
              {student.fullName} ({student.rollNumber})
            </option>
          ))}
        </SelectField>
        <SelectField label="Destination section" required value={destinationSectionId} onChange={(event) => setDestinationSectionId(event.target.value)}>
          <option value="">Select destination</option>
          {sections
            .filter((section) => section.id !== selectedStudent?.sectionId)
            .map((section) => (
              <option key={section.id} value={section.id}>
                {section.className} - {section.name} ({section.studentCount}/{section.capacity})
              </option>
            ))}
        </SelectField>
        <InputField label="Effective date" type="date" required value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
        <div className="sm:col-span-2">
          <InputField label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Promotion, correction, request..." />
        </div>
      </div>
      {error != null && <p role="alert" className="mt-3 text-sm text-red-600">{toUserMessage(error)}</p>}
      <div className="mt-4 flex justify-end">
        <Button loading={pending} disabled={!studentId || !destinationSectionId || !effectiveDate} onClick={onSubmit}>
          Transfer student
        </Button>
      </div>
    </div>
  );
}

function BulkShuffle({
  sections, students, sourceSectionId, setSourceSectionId, distribution, setDistribution,
  destinationIds, setDestinationIds, manualAssignments, setManualAssignments,
  search, setSearch, effectiveDate, setEffectiveDate, reason, setReason,
  previewRows, capacityValid, pending, onPreview,
}: {
  sections: ShuffleSectionOption[];
  students: TransferStudent[];
  sourceSectionId: string;
  setSourceSectionId: (value: string) => void;
  distribution: Distribution;
  setDistribution: (value: Distribution) => void;
  destinationIds: string[];
  setDestinationIds: (value: string[]) => void;
  manualAssignments: Record<string, string>;
  setManualAssignments: (value: Record<string, string>) => void;
  search: string;
  setSearch: (value: string) => void;
  effectiveDate: string;
  setEffectiveDate: (value: string) => void;
  reason: string;
  setReason: (value: string) => void;
  previewRows: { student: TransferStudent | undefined; section: ShuffleSectionOption | undefined; valid: boolean }[];
  capacityValid: boolean;
  pending: boolean;
  onPreview: () => void;
}) {
  const toggleDestination = (id: string) => {
    setDestinationIds(destinationIds.includes(id)
      ? destinationIds.filter((value) => value !== id)
      : [...destinationIds, id]);
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-4">
        <SelectField label="Source section" value={sourceSectionId} onChange={(event) => setSourceSectionId(event.target.value)}>
          <option value="">All active sections</option>
          {sections.map((section) => (
            <option key={section.id} value={section.id}>{section.className} - {section.name}</option>
          ))}
        </SelectField>
        <SelectField label="Distribution" value={distribution} onChange={(event) => setDistribution(event.target.value as Distribution)}>
          <option value="manual">Manual distribution</option>
          <option value="equal">Equal distribution</option>
          <option value="random">Random distribution</option>
        </SelectField>
        <InputField label="Effective date" type="date" required value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
        <InputField label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Section reshuffle" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h3 className="mb-3 font-semibold">Destination sections</h3>
          <div className="grid max-h-72 gap-2 overflow-y-auto">
            {sections.map((section) => (
              <label key={section.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                <input type="checkbox" checked={destinationIds.includes(section.id)} onChange={() => toggleDestination(section.id)} />
                <span className="flex-1">{section.className} - {section.name}</span>
                <Badge tone={section.studentCount >= section.capacity ? "warning" : "success"}>
                  {section.studentCount}/{section.capacity}
                </Badge>
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <SearchInput initial={search} onSearch={setSearch} placeholder="Search students" />
          </div>
          {students.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No active students found for this source.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Current section</th>
                    {distribution === "manual" && <th className="px-4 py-3">Destination</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((student) => (
                    <tr key={student.studentId}>
                      <td className="px-4 py-3"><strong>{student.fullName}</strong><span className="block text-xs text-slate-500">{student.rollNumber}</span></td>
                      <td className="px-4 py-3">{student.sectionName || "Not assigned"}</td>
                      {distribution === "manual" && (
                        <td className="px-4 py-3">
                          <SelectField label="" value={manualAssignments[student.studentId] ?? ""}
                            onChange={(event) => setManualAssignments({ ...manualAssignments, [student.studentId]: event.target.value })}>
                            <option value="">Select section</option>
                            {sections.filter((section) => destinationIds.includes(section.id)).map((section) => (
                              <option key={section.id} value={section.id}>{section.className} - {section.name}</option>
                            ))}
                          </SelectField>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {previewRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Distribution preview</h3>
            <Badge tone={capacityValid ? "success" : "danger"}>{capacityValid ? "Capacity valid" : "Capacity exceeded"}</Badge>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {previewRows.map((row) => (
              <div key={row.student?.studentId} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                <strong>{row.student?.fullName}</strong>
                <span className="block text-xs text-slate-500">
                  → {row.section ? `${row.section.className} - ${row.section.name}` : "No destination"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <Button
          loading={pending}
          disabled={students.length === 0 || destinationIds.length === 0 || previewRows.length === 0 || !capacityValid}
          onClick={onPreview}
        >
          Preview & Confirm Shuffle
        </Button>
      </div>
    </div>
  );
}
