import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("@school/shared", async (orig) => ({ ...(await orig<typeof import("@school/shared")>()), useAuth: () => ({ user: { fullName: "School Admin" } }) }));
const api = vi.hoisted(() => ({ counts: vi.fn(), activity: vi.fn() }));
vi.mock("../lib/api/overview", async (orig) => ({ ...(await orig<typeof import("../lib/api/overview")>()), fetchOverviewCounts: api.counts, fetchRecentActivity: api.activity }));
import OverviewPage from "./OverviewPage";

const view = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OverviewPage /></QueryClientProvider>);

describe("OverviewPage", () => {
  it("renders real figures and activity", async () => {
    api.counts.mockResolvedValue({ students: 120, teachers: 9, inactiveAccounts: 3, awaitingFirstLogin: 7 });
    api.activity.mockResolvedValue([{ id: 1, action: "account.create", entityType: "profile", entityId: "x", actorName: "School Admin", createdAt: new Date().toISOString() }]);
    view();
    expect(await screen.findByText("120")).toBeInTheDocument(); expect(screen.getByText("Account created")).toBeInTheDocument();
  });
  it("shows empty activity and error states, never fake numbers", async () => {
    api.counts.mockRejectedValue({ code: "42501" }); api.activity.mockResolvedValue([]);
    view();
    expect(await screen.findByText("No activity yet")).toBeInTheDocument();
    expect(await screen.findAllByText("Unavailable")).toHaveLength(4);
    expect(screen.getByRole("alert")).toHaveTextContent(/could not load counts/i);
  });
});
