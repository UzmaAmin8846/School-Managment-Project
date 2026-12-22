import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("../auth", () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));

import { fetchAcademicYears, setCurrentAcademicYear } from "./academics";

beforeEach(() => {
  mocks.from.mockReset();
  mocks.rpc.mockReset();
});

describe("academics API", () => {
  it("fetches academic years from the real table", async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [{
          id: "year-1", name: "2026-2027", start_date: "2026-04-01", end_date: "2027-03-31",
          is_current: true, is_active: true, created_at: "", updated_at: "",
        }],
        error: null,
      }),
    };
    mocks.from.mockReturnValue(query);

    const years = await fetchAcademicYears();

    expect(mocks.from).toHaveBeenCalledWith("academic_years");
    expect(years[0].name).toBe("2026-2027");
  });

  it("sets the selected academic year through the database RPC", async () => {
    mocks.rpc.mockResolvedValue({ error: null });
    await setCurrentAcademicYear("year-1");
    expect(mocks.rpc).toHaveBeenCalledWith("set_academic_year_current", { p_id: "year-1" });
  });
});
