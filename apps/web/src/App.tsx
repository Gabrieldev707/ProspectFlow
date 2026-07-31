import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell.js";
import { LoadingState } from "./components/states.js";
import { AuthProvider, useAuth } from "./lib/auth.js";

const DashboardPage = lazy(() => import("./pages/DashboardPage.js").then((module) => ({ default: module.DashboardPage })));
const CompaniesPage = lazy(() => import("./pages/CompaniesPage.js").then((module) => ({ default: module.CompaniesPage })));
const CompanyDetailPage = lazy(() => import("./pages/CompanyDetailPage.js").then((module) => ({ default: module.CompanyDetailPage })));
const CRMPage = lazy(() => import("./pages/CRMPage.js").then((module) => ({ default: module.CRMPage })));
const HermesApprovalsPage = lazy(() => import("./pages/HermesApprovalsPage.js").then((module) => ({ default: module.HermesApprovalsPage })));
const LearningPage = lazy(() => import("./pages/LearningPage.js").then((module) => ({ default: module.LearningPage })));
const LoginPage = lazy(() => import("./pages/LoginPage.js").then((module) => ({ default: module.LoginPage })));
const NewSearchPage = lazy(() => import("./pages/NewSearchPage.js").then((module) => ({ default: module.NewSearchPage })));
const OpportunitiesPage = lazy(() => import("./pages/OpportunitiesPage.js").then((module) => ({ default: module.OpportunitiesPage })));
const NewProposalPage = lazy(() => import("./pages/NewProposalPage.js").then((module) => ({ default: module.NewProposalPage })));
const ProposalEditorPage = lazy(() => import("./pages/ProposalEditorPage.js").then((module) => ({ default: module.ProposalEditorPage })));
const ProposalsPage = lazy(() => import("./pages/ProposalsPage.js").then((module) => ({ default: module.ProposalsPage })));
const QuotePage = lazy(() => import("./pages/QuotePage.js").then((module) => ({ default: module.QuotePage })));
const RadarPage = lazy(() => import("./pages/RadarPage.js").then((module) => ({ default: module.RadarPage })));
const RegisterPage = lazy(() => import("./pages/RegisterPage.js").then((module) => ({ default: module.RegisterPage })));
const SearchDetailPage = lazy(() => import("./pages/SearchDetailPage.js").then((module) => ({ default: module.SearchDetailPage })));
const SearchesPage = lazy(() => import("./pages/SearchesPage.js").then((module) => ({ default: module.SearchesPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage.js").then((module) => ({ default: module.SettingsPage })));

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
          <Suspense fallback={<LoadingState label="Carregando página..." />}>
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
              <Route path="radar" element={<RadarPage />} />
              <Route path="opportunities" element={<OpportunitiesPage />} />
              <Route path="companies" element={<CompaniesPage />} />
              <Route path="companies/:companyId" element={<CompanyDetailPage />} />
              <Route path="crm" element={<CRMPage />} />
              <Route path="approvals" element={<HermesApprovalsPage />} />
              <Route path="learning" element={<LearningPage />} />
              <Route path="quote" element={<QuotePage />} />
              <Route path="proposals" element={<ProposalsPage />} />
              <Route path="proposals/new" element={<NewProposalPage />} />
              <Route path="proposals/:proposalId" element={<ProposalEditorPage />} />
              <Route path="proposals/:proposalId/edit" element={<ProposalEditorPage />} />
              <Route path="proposals/:proposalId/preview" element={<ProposalEditorPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
