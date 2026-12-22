import { describe, expect, it } from "vitest";
import { isPermanentError, toUserMessage } from "./errors";
import { formatDate, formatDateTime, formatPKR, timeAgo } from "./format";
import { clampPage, pageRange, totalPages } from "./pagination";
import { NAV } from "./nav";
import { describeAction } from "./api/overview";

describe("toUserMessage", () => {
  it("maps known Postgres / PostgREST codes without leaking internals", () => {
    expect(toUserMessage({ code: "42501", message: 'permission denied for table "students"' })).toBe("You don't have permission to do that.");
    expect(toUserMessage({ code: "23505", message: 'duplicate key value violates unique constraint "students_roll_number_key"' })).toMatch(/already exists/);
    expect(toUserMessage({ code: "PGRST301" })).toMatch(/session has expired/);
    expect(toUserMessage(new TypeError("Failed to fetch"))).toMatch(/Network problem/);
    expect(toUserMessage({ code: "XX000", message: "relation foo does not exist" })).toBe("Something went wrong. Please try again.");
    expect(toUserMessage(null)).toBe("Something went wrong. Please try again.");
  });
  it("surfaces our own human-written rule messages (check violations)", () => {
    expect(toUserMessage({ code: "23514", message: "roll_number cannot be changed after admission" })).toBe("roll_number cannot be changed after admission");
  });
  it("surfaces a descriptive Edge Function error", () => {
    expect(toUserMessage({ message: "session revocation failed" })).toBe("session revocation failed");
  });
  it("explains missing Supabase schema setup instead of showing a generic error", () => {
    expect(toUserMessage({
      code: "PGRST205",
      message: "Could not find the table public.academic_years in the schema cache",
    })).toMatch(/migration/i);
  });
  it("does not retry permanent errors", () => {
    expect(isPermanentError({ code: "42501" })).toBe(true);
    expect(isPermanentError({ status: 404 })).toBe(true);
    expect(isPermanentError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
describe("format", () => {
  it("formats PKR (numbers and NUMERIC strings) and handles empties", () => {
    expect(formatPKR(1500)).toMatch(/1,500\.00/); expect(formatPKR("2500.5")).toMatch(/2,500\.50/);
    expect(formatPKR(1500)).toMatch(/Rs|PKR/);
    expect(formatPKR(null)).toBe("—"); expect(formatPKR("abc")).toBe("—");
  });
  it("formats dates without timezone drift for date-only strings", () => {
    expect(formatDate("2026-03-05")).toBe("05 Mar 2026"); expect(formatDate(null)).toBe("—"); expect(formatDate("garbage")).toBe("—");
    expect(formatDateTime("not a date")).toBe("—");
  });
  it("timeAgo buckets", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(timeAgo("2026-06-01T11:59:50Z", now)).toBe("just now");
    expect(timeAgo("2026-06-01T11:30:00Z", now)).toBe("30 min ago");
    expect(timeAgo("2026-06-01T09:00:00Z", now)).toBe("3 h ago");
    expect(timeAgo("2026-05-30T12:00:00Z", now)).toBe("2 d ago");
  });
});
describe("pagination", () => {
  it("computes inclusive 0-based ranges", () => {
    expect(pageRange(1, 25)).toEqual({ from: 0, to: 24 }); expect(pageRange(3, 10)).toEqual({ from: 20, to: 29 });
    expect(pageRange(0, 10)).toEqual({ from: 0, to: 9 });
  });
  it("totals and clamps", () => {
    expect(totalPages(0, 25)).toBe(1); expect(totalPages(51, 25)).toBe(3); expect(clampPage(9, 51, 25)).toBe(3); expect(clampPage(-2, 51, 25)).toBe(1);
  });
});
describe("nav config", () => {
  it("has unique routes and ready modules are listed", () => {
    const items = NAV.flatMap((g) => g.items);
    expect(new Set(items.map((i) => i.to)).size).toBe(items.length);
    expect(items.filter((i) => i.status === "ready").map((i) => i.label)).toEqual(["Overview", "Teachers", "Classes & Sections", "Transfers & Shuffle", "Subjects & Assignments"]);
  });
});
describe("audit action labels", () => {
  it("humanises known and unknown actions", () => {
    expect(describeAction("account.create")).toBe("Account created"); expect(describeAction("fee.payment_void")).toBe("fee payment void");
  });
});
