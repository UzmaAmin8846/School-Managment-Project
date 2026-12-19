import { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog, DataTable, Modal, SearchInput, ToastProvider, useToast, type Column } from "./index";

interface Row { id: string; name: string }
const cols: Column<Row>[] = [{ key: "name", header: "Name", sortKey: "name", cell: (r) => r.name }];
const base = { caption: "People", columns: cols, getRowId: (r: Row) => r.id, page: 1, pageSize: 25, total: 2, onPageChange: () => {} };

describe("DataTable", () => {
  it("shows a loading state", () => {
    render(<DataTable {...base} rows={undefined} isLoading />);
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });
  it("shows an error with retry", async () => {
    const onRetry = vi.fn();
    render(<DataTable {...base} rows={undefined} error={{ code: "42501" }} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/permission/i);
    await userEvent.click(screen.getByRole("button", { name: /try again/i })); expect(onRetry).toHaveBeenCalled();
  });
  it("shows an empty state with its action", () => {
    render(<DataTable {...base} rows={[]} total={0} emptyTitle="No students" emptyAction={<button>Add student</button>} />);
    expect(screen.getByText("No students")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Add student" })).toBeInTheDocument();
  });
  it("renders rows, sorts and paginates", async () => {
    const onSort = vi.fn(), onPage = vi.fn();
    render(<DataTable {...base} rows={[{ id: "1", name: "Ayesha" }, { id: "2", name: "Bilal" }]} total={60} pageSize={25}
      sort={{ key: "name", dir: "asc" }} onSortChange={onSort} onPageChange={onPage} />);
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute("aria-sort", "ascending");
    await userEvent.click(screen.getByRole("button", { name: /name/i })); expect(onSort).toHaveBeenCalledWith({ key: "name", dir: "desc" });
    expect(screen.getByText(/Showing/)).toHaveTextContent("1–25 of 60");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Next" })); expect(onPage).toHaveBeenCalledWith(2);
  });
});

describe("Modal", () => {
  it("is labelled, traps focus, closes on Escape and restores focus", async () => {
    const onClose = vi.fn();
    function Host() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>open</button>
        <Modal open={open} onClose={() => { onClose(); setOpen(false); }} title="Edit thing" footer={<button>Save</button>}><input aria-label="field" /></Modal></>;
    }
    render(<Host />);
    const opener = screen.getByRole("button", { name: "open" }); await userEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Edit thing" }); expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByLabelText("field")).toHaveFocus();
    await userEvent.tab(); expect(within(dialog).getByRole("button", { name: "Save" })).toHaveFocus();
    await userEvent.tab(); expect(within(dialog).getByLabelText("field")).toHaveFocus();      // wrapped, never escapes
    await userEvent.keyboard("{Escape}"); expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(opener).toHaveFocus();
  });
});

describe("ConfirmDialog", () => {
  it("runs onConfirm, and keeps the dialog open with a safe message when it fails", async () => {
    const onConfirm = vi.fn().mockRejectedValue({ code: "42501" });
    render(<ConfirmDialog open title="Archive student?" description="History is kept." confirmLabel="Archive" destructive onConfirm={onConfirm} onCancel={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("alert")).toHaveTextContent(/permission/i);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("cancel does not confirm", async () => {
    const onConfirm = vi.fn(), onCancel = vi.fn();
    render(<ConfirmDialog open title="t" description="d" onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" })); expect(onCancel).toHaveBeenCalled(); expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("Toast", () => {
  it("announces and auto-dismisses", () => {
    vi.useFakeTimers();
    function Btn() { const t = useToast(); return <button onClick={() => t.error("Save failed")}>go</button>; }
    render(<ToastProvider durationMs={1000}><Btn /></ToastProvider>);
    act(() => { screen.getByText("go").click(); });
    expect(screen.getByRole("alert")).toHaveTextContent("Save failed");
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("SearchInput", () => {
  it("debounces and trims", async () => {
    const onSearch = vi.fn();
    render(<SearchInput onSearch={onSearch} label="Search students" />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Search students" }), "  ali ");
    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith("ali"), { timeout: 1500 });
    expect(onSearch.mock.calls.filter((c) => c[0] === "ali").length).toBe(1);
  });
});
