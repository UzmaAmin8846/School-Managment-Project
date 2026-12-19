import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn() }));

vi.mock("../auth", () => ({
  supabase: {
    rpc: mocks.rpc,
    functions: { invoke: mocks.invoke },
  },
}));

import { createTeacher, fetchTeachers, setTeacherActive, updateTeacher } from "./teachers";

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.invoke.mockReset();
});

describe("teacher API", () => {
  it("maps paginated RPC rows to the UI shape", async () => {
    mocks.rpc.mockResolvedValue({
      data: [{
        user_id: "u1", teacher_id: "t1", full_name: "Ada Teacher", email: "ada@school.test",
        phone: "555", employee_number: "EMP-1", qualification: "M.Ed.",
        is_active: true, must_change_password: false,
        created_at: "2026-01-01T00:00:00Z", total_count: 1,
      }],
      error: null,
    });
    const result = await fetchTeachers({
      search: "Ada", active: "active", pending: "complete", qualification: "M.Ed.",
      page: 1, pageSize: 25, sortKey: "full_name", sortDir: "asc",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("list_teachers", expect.objectContaining({
      p_search: "Ada", p_active: "active", p_pending: "complete", p_page: 1,
    }));
    expect(result).toEqual({
      rows: [{
        userId: "u1", teacherId: "t1", fullName: "Ada Teacher", email: "ada@school.test",
        phone: "555", employeeNumber: "EMP-1", qualification: "M.Ed.",
        isActive: true, mustChangePassword: false, createdAt: "2026-01-01T00:00:00Z",
      }],
      total: 1,
    });
  });

  it("creates, updates and changes teacher account status", async () => {
    mocks.invoke.mockResolvedValue({ data: { user_id: "u1", temporary_password: "TempPassword1!" }, error: null });
    await createTeacher({
      role: "teacher", full_name: "Ada Teacher", email: "ada@school.test",
      employee_number: "EMP-1", qualification: "M.Ed.",
    });
    expect(mocks.invoke).toHaveBeenCalledWith("create-user", expect.any(Object));

    mocks.invoke.mockResolvedValue({ data: null, error: null });
    await updateTeacher({
      user_id: "u1", full_name: "Ada Teacher", email: "ada@school.test",
      employee_number: "EMP-1", qualification: "M.Ed.",
    });
    expect(mocks.invoke).toHaveBeenCalledWith("update-teacher", expect.any(Object));

    await setTeacherActive("u1", false);
    expect(mocks.invoke).toHaveBeenCalledWith("set-account-active", {
      body: { user_id: "u1", active: false },
    });
  });
});
