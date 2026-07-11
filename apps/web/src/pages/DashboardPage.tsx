import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CalendarCheck,
  FileText,
  Globe,
  MessageSquare,
  Reply,
  Target,
  Trophy
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  type CRMActivityDTO,
  type DashboardCitySliceDTO,
  type DashboardFunnelStageDTO,
  type DashboardServiceSliceDTO,
  type DashboardSummaryDTO
} from "@prospectflow/shared";
import { EmptyState, LoadingState } from "../components/states.js";
import { api } from "../lib/api.js";
import {
  ACTIVITY_TYPE_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  SERVICE_LABELS,
  formatDateTime
} from "../lib/labels.js";

const CHART = {
  series: "#2a78d6",
  grid: "#e1e0d9",
  ink: "#52514e",
  muted: "#898781"
};

type RecentActivity = CRMActivityDTO & { companyName: string };

function HorizontalBarChart({
  data,
  height
}: {
  data: { label: string; count: number }[];
  height: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 8 }}>
        <CartesianGrid horizontal={false} stroke={CHART.grid} />
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="label"
          width={128}
          axisLine={false}
          tickLine={false}
          tick={{ fill: CHART.ink, fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: "rgba(42, 120, 214, 0.06)" }}
          contentStyle={{
            borderRadius: 8,
            border: "1px solid #e4e7ec",
            fontSize: 13
          }}
          formatter={(value) => [String(value), "Oportunidades"]}
        />
        <Bar dataKey="count" fill={CHART.series} barSize={16} radius={[0, 4, 4, 0]}>
          <LabelList
            dataKey="count"
            position="right"
            style={{ fill: CHART.ink, fontSize: 12 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: async () => (await api.get<DashboardSummaryDTO>("/dashboard/summary")).data
  });
  const funnelQuery = useQuery({
    queryKey: ["dashboard", "funnel"],
    queryFn: async () =>
      (await api.get<DashboardFunnelStageDTO[]>("/dashboard/funnel")).data
  });
  const servicesQuery = useQuery({
    queryKey: ["dashboard", "services"],
    queryFn: async () =>
      (await api.get<DashboardServiceSliceDTO[]>("/dashboard/services")).data
  });
  const citiesQuery = useQuery({
    queryKey: ["dashboard", "cities"],
    queryFn: async () =>
      (await api.get<DashboardCitySliceDTO[]>("/dashboard/cities")).data
  });
  const activitiesQuery = useQuery({
    queryKey: ["dashboard", "recent-activities"],
    queryFn: async () =>
      (await api.get<RecentActivity[]>("/dashboard/recent-activities")).data
  });

  const summary = summaryQuery.data;

  if (summaryQuery.isLoading) {
    return (
      <main className="page">
        <LoadingState label="Carregando dashboard..." />
      </main>
    );
  }

  const kpis = [
    { label: "Oportunidades", value: summary?.totalOpportunities ?? 0, icon: Target },
    {
      label: "Prioridade muito alta",
      value: summary?.veryHighOpportunities ?? 0,
      icon: Trophy
    },
    {
      label: "Empresas sem site",
      value: summary?.companiesWithoutWebsite ?? 0,
      icon: Globe
    },
    { label: "Contatadas", value: summary?.contacted ?? 0, icon: MessageSquare },
    { label: "Respostas", value: summary?.replied ?? 0, icon: Reply },
    { label: "Reuniões", value: summary?.meetings ?? 0, icon: CalendarCheck },
    { label: "Propostas", value: summary?.proposals ?? 0, icon: FileText },
    { label: "Vendas ganhas", value: summary?.won ?? 0, icon: Building2 }
  ];

  const funnelData = (funnelQuery.data ?? [])
    .filter((stage) => stage.status !== "LOST")
    .map((stage) => ({
      label: OPPORTUNITY_STATUS_LABELS[stage.status],
      count: stage.count
    }));

  const servicesData = (servicesQuery.data ?? []).slice(0, 8).map((slice) => ({
    label: SERVICE_LABELS[slice.service],
    count: slice.count
  }));

  const citiesData = (citiesQuery.data ?? []).slice(0, 8).map((slice) => ({
    label: slice.city,
    count: slice.count
  }));

  const hasData = (summary?.totalOpportunities ?? 0) > 0;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>
            Visão geral da prospecção
            {summary ? ` · score médio ${summary.averageScore}` : ""}
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        {kpis.map(({ label, value, icon: Icon }) => (
          <div key={label} className="kpi-card">
            <span className="kpi-label">
              <Icon size={15} />
              {label}
            </span>
            <span className="kpi-value">{value.toLocaleString("pt-BR")}</span>
          </div>
        ))}
      </div>

      {!hasData ? (
        <div className="card">
          <EmptyState
            title="Nenhuma oportunidade ainda"
            description="Crie uma pesquisa para descobrir empresas e gerar oportunidades."
          />
        </div>
      ) : (
        <>
          <div className="charts-grid">
            <div className="card">
              <div className="card-header">
                <h2>Funil de vendas</h2>
              </div>
              <div className="card-body">
                <HorizontalBarChart data={funnelData} height={280} />
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <h2>Oportunidades por serviço</h2>
              </div>
              <div className="card-body">
                <HorizontalBarChart data={servicesData} height={280} />
              </div>
            </div>
          </div>

          <div className="charts-grid">
            <div className="card">
              <div className="card-header">
                <h2>Oportunidades por cidade</h2>
              </div>
              <div className="card-body">
                <HorizontalBarChart data={citiesData} height={240} />
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <h2>Atividades recentes</h2>
              </div>
              <div className="card-body">
                {(activitiesQuery.data ?? []).length === 0 ? (
                  <EmptyState title="Sem atividades registradas" />
                ) : (
                  <div className="timeline">
                    {(activitiesQuery.data ?? []).slice(0, 6).map((activity) => (
                      <div key={activity.id} className="timeline-item">
                        <div className="timeline-body">
                          <span className="timeline-title">
                            {activity.companyName}: {activity.title}
                          </span>
                          <span className="timeline-meta">
                            {ACTIVITY_TYPE_LABELS[activity.type]} ·{" "}
                            {formatDateTime(activity.createdAt)}
                            {activity.userName ? ` · ${activity.userName}` : ""}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
