import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const signOut = vi.fn();
vi.mock("@school/shared", async (orig) => ({
  ...(await orig<typeof import("@school/shared")>()),
  useAuth: () => ({ status: "authenticated", user: { id: "1", role: "admin", fullName: "School Admin", email: "a@x.com", rollNumber: null, mustChangePassword: false }, signOut }),
}));
import { AdminLayout } from "./AdminLayout";

const renderAt = (path = "/") => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route element={<AdminLayout />}><Route path="/" element={<h1>Overview page</h1>} /></Route></Routes></MemoryRouter>);

describe("AdminLayout", () => {
  it("renders navigation, user menu and page content", async () => {
    renderAt();
    expect(screen.getByRole("heading", { name: "Overview page" })).toBeInTheDocument();
    const nav = screen.getAllByRole("navigation", { name: "Main navigation" })[0];
    expect(within(nav).getByRole("link", { name: /Overview/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("School Admin")).toBeInTheDocument();
  });
  it("shows unbuilt modules as disabled, not as links", () => {
    renderAt();
    const nav = screen.getAllByRole("navigation", { name: "Main navigation" })[0];
    expect(within(nav).queryByRole("link", { name: /Students/ })).not.toBeInTheDocument();
    expect(within(nav).getByText("Students").closest("[aria-disabled='true']")).not.toBeNull();
  });
  it("user menu offers change password and sign out", async () => {
    renderAt();
    await userEvent.click(screen.getByRole("button", { name: /School Admin/ }));
    expect(screen.getByRole("menuitem", { name: "Change password" })).toHaveAttribute("href", "/change-password");
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" })); expect(signOut).toHaveBeenCalled();
  });
  it("opens the mobile drawer and closes it with Escape", async () => {
    renderAt();
    await userEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("dialog", { name: "Navigation menu" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}"); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
