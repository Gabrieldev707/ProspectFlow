import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell.js";
import { LoadingState } from "./components/states.js";
import { AuthProvider, useAuth } from "./lib/auth.js";
import { CompaniesPage } from "./pages/CompaniesPage.js";
import { CompanyDetailPage } from "./pages/CompanyDetailPage.js";
import { CRMPage } from "./pages/CRMPage.js";
import { DashboardPage } from "./pages/DashboardPage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { NewSearchPage } from "./pages/NewSearchPage.js";
import { OpportunitiesPage } from "./pages/OpportunitiesPage.js";
import { NewProposalPage } from "./pages/NewProposalPage.js";
import { ProposalEditorPage } from "./pages/ProposalEditorPage.js";
import { ProposalsPage } from "./pages/ProposalsPage.js";
import { RegisterPage } from "./pages/RegisterPage.js";
import { SearchDetailPage } from "./pages/SearchDetailPage.js";
import { SearchesPage } from "./pages/SearchesPage.js";
import { SettingsPage } from "./pages/SettingsPage.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000
    }
  }
});

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-layout">
        <LoadingState label="Carregando..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-layout">
        <LoadingState label="Carregando..." />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/app" replace />} />
            <Route
              path="/login"
              element={
                <RedirectIfAuthed>
                  <LoginPage />
                </RedirectIfAuthed>
              }
            />
            <Route
              path="/register"
              element={
                <RedirectIfAuthed>
                  <RegisterPage />
                </RedirectIfAuthed>
              }
            />
            <Route
              path="/app"
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="searches" element={<SearchesPage />} />
              <Route path="searches/new" element={<NewSearchPage />} />
              <Route path="searches/:searchId" element={<SearchDetailPage />} />
              <Route path="opportunities" element={<OpportunitiesPage />} />
              <Route path="companies" element={<CompaniesPage />} />
              <Route path="companies/:companyId" element={<CompanyDetailPage />} />
              <Route path="crm" element={<CRMPage />} />
              <Route path="proposals" element={<ProposalsPage />} />
              <Route path="proposals/new" element={<NewProposalPage />} />
              <Route path="proposals/:proposalId" element={<ProposalEditorPage />} />
              <Route path="proposals/:proposalId/edit" element={<ProposalEditorPage />} />
              <Route path="proposals/:proposalId/preview" element={<ProposalEditorPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
