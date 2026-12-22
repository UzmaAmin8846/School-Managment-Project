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

import { setSubjectActive, upsertSubject } from "./subjects";

beforeEach(() => {
  mocks.from.mockReset();
  mocks.rpc.mockReset();
});

describe("subjects API", () => {
  it("creates or updates a subject without deleting its historical record", async () => {
    const query = {
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ error: null }),
    };
    mocks.from.mockReturnValue(query);

    await upsertSubject({
      id: "subject-1",
      name: "Mathematics",
      code: "MATH",
      shortName: "Math",
      description: "Core mathematics",
      isActive: true,
    });

    expect(mocks.from).toHaveBeenCalledWith("subjects");
    expect(query.update).toHaveBeenCalled();
  });

  it("deactivates and reactivates a subject in place", async () => {
    const query = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ error: null }),
    };
    mocks.from.mockReturnValue(query);

    await setSubjectActive("subject-1", false);
    await setSubjectActive("subject-1", true);

    expect(query.update).toHaveBeenCalledTimes(2);
  });
});
