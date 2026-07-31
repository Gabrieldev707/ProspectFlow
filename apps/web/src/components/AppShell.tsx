import { useQuery } from "@tanstack/react-query";
import {
  Brain,
  Building2,
  Bot,
  Calculator,
  Coins,
  FileText,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Radar,
  Search,
  Settings,
  Target
} from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { type CreditsSummaryDTO } from "@prospectflow/shared";
import { api } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";

const NAV_ITEMS = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/app/searches", label: "Pesquisas", icon: Search, end: false },
  { to: "/app/radar", label: "Radar local", icon: Radar, end: false },
  { to: "/app/opportunities", label: "Oportunidades", icon: Target, end: false },
  { to: "/app/companies", label: "Empresas", icon: Building2, end: false },
  { to: "/app/crm", label: "CRM", icon: KanbanSquare, end: false },
  { to: "/app/approvals", label: "Hermes", icon: Bot, end: false },
  { to: "/app/proposals", label: "Propostas", icon: FileText, end: false },
  { to: "/app/quote", label: "Orçamento", icon: Calculator, end: false },
  { to: "/app/learning", label: "Aprendizado", icon: Brain, end: false },
  { to: "/app/settings", label: "Configurações", icon: Settings, end: false }
];

export function AppShell() {
  const { user, organization, logout } = useAuth();
  const navigate = useNavigate();

  const creditsQuery = useQuery({
    queryKey: ["credits"],
    queryFn: async () => (await api.get<CreditsSummaryDTO>("/credits")).data,
    refetchInterval: 30_000
  });

  const credits = creditsQuery.data?.credits ?? organization?.credits ?? 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Radar size={22} />
          <span>ProspectFlow</span>
        </div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}>
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="info-row small">
            <Coins size={15} />
            <span>{credits.toLocaleString("pt-BR")} créditos</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              void logout().then(() => navigate("/login"));
            }}
          >
            <LogOut size={15} />
            Sair
          </button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <span className="muted small">{organization?.name}</span>
          <div className="topbar-user">
            <span className="small">{user?.name}</span>
          </div>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
