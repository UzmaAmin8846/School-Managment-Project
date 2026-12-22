import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@school/shared";
import { authService } from "./lib/auth";
import { queryClient } from "./lib/queryClient";
import { PublicOnly, RequireAuth } from "./components/guards";
import { ToastProvider } from "./components/ui";
import { AdminLayout } from "./components/layout/AdminLayout";
import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ChangePasswordPage from "./pages/ChangePasswordPage";
import OverviewPage from "./pages/OverviewPage";
import TeachersPage from "./pages/TeachersPage";
import ClassesSectionsPage from "./pages/ClassesSectionsPage";
import TransfersShufflePage from "./pages/TransfersShufflePage";
import SubjectsAssignmentsPage from "./pages/SubjectsAssignmentsPage";
import NotFoundPage from "./pages/NotFoundPage";
import { UnauthorizedPage } from "./pages/Misc";

/** Revalidate role/active flag on tab focus, and NEVER keep one user's cached data after sign-out. */
function SessionEffects() {
  const { refresh, status } = useAuth();
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);
  useEffect(() => { if (status === "unauthenticated") queryClient.clear(); }, [status]);
  return null;
}

export default function App() {
  return (
    <AuthProvider service={authService}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <SessionEffects />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              <Route element={<PublicOnly />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route element={<RequireAuth roles={["admin", "teacher", "student"]} />}>
                <Route path="/change-password" element={<ChangePasswordPage />} />
              </Route>
              <Route element={<RequireAuth roles={["admin"]} />}>
                <Route element={<AdminLayout />}>
                  <Route path="/" element={<OverviewPage />} />
                  <Route path="/teachers" element={<TeachersPage />} />
                  <Route path="/classes" element={<ClassesSectionsPage />} />
                  <Route path="/transfers" element={<TransfersShufflePage />} />
                  <Route path="/subjects" element={<SubjectsAssignmentsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}
