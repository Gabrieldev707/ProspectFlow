import {
  ArrowRight,
  Building2,
  CalendarCheck,
  FileText,
  Globe2,
  MessageSquare,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap
} from "lucide-react";
import { Link } from "react-router-dom";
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
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import {
  useDashboardCities,
  useDashboardFunnel,
  useDashboardServices,
  useDashboardSummary,
  useRecentActivities
} from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatNullableRate } from "../lib/crm-presentation.js";
import {
  ACTIVITY_TYPE_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  SERVICE_LABELS,
  formatCurrency,
  formatDateTime
} from "../lib/labels.js";

const CHART = {
  series: "#2a78d6",
  grid: "#e9edf2",
  ink: "#52565e"
};

interface HorizontalBarChartProps {
  data: { label: string; count: number }[];
  height: number;
  color?: string;
  valueLabel?: string;
}

function HorizontalBarChart({
  data,
  height,
  color = CHART.series,
  valueLabel = "Oportunidades"
}: HorizontalBarChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 8 }}>
        <CartesianGrid horizontal={false} stroke={CHART.grid} />
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="label"
          width={132}
          axisLine={false}
          tickLine={false}
          tick={{ fill: CHART.ink, fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: "rgba(42, 120, 214, 0.05)" }}
          contentStyle={{
            borderRadius: 10,
            border: "1px solid #e4e7ec",
            boxShadow: "0 8px 24px rgba(16, 24, 40, 0.1)",
            fontSize: 12
          }}
          formatter={(value) => [String(value), valueLabel]}
        />
        <Bar dataKey="count" fill={color} barSize={15} radius={[0, 5, 5, 0]}>
          <LabelList dataKey="count" position="right" style={{ fill: CHART.ink, fontSize: 11 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function percentage(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

export function DashboardPage() {
  const summaryQuery = useDashboardSummary();
  const funnelQuery = useDashboardFunnel();
  const servicesQuery = useDashboardServices();
  const citiesQuery = useDashboardCities();
  const activitiesQuery = useRecentActivities();

  const summary = summaryQuery.data;
  const allQueries = [summaryQuery, funnelQuery, servicesQuery, citiesQuery, activitiesQuery];
  const isRefreshing = allQueries.some((query) => query.isFetching);

  const refreshAll = () => {
    for (const query of allQueries) void query.refetch();
  };

  if (summaryQuery.isLoading) {
    return (
      <main className="page dashboard-page">
        <LoadingState label="Carregando visão comercial..." />
      </main>
    );
  }

  if (summaryQuery.isError) {
    return (
      <main className="page dashboard-page">
        <ErrorState
          message={apiErrorMessage(summaryQuery.error)}
          onRetry={() => void summaryQuery.refetch()}
        />
      </main>
    );
  }

  const funnelData = (funnelQuery.data ?? [])
    .filter((stage) => stage.status !== "LOST")
    .map((stage) => ({
      label: OPPORTUNITY_STATUS_LABELS[stage.status],
      count: stage.count
    }));

  const servicesData = (servicesQuery.data ?? []).slice(0, 7).map((slice) => ({
    label: SERVICE_LABELS[slice.service],
    count: slice.count
  }));

  const citiesData = (citiesQuery.data ?? []).slice(0, 7).map((slice) => ({
    label: slice.city,
    count: slice.count
  }));

  const hasData = (summary?.totalOpportunities ?? 0) > 0;
  const total = summary?.totalOpportunities ?? 0;
  const contactRate = percentage(summary?.contacted ?? 0, total);
  const responseRate = summary?.responseRate ?? null;
  const meetingRate = summary?.meetingRate ?? null;
  const winRate = summary?.closingRate ?? null;
  const responseRateLabel = formatNullableRate(responseRate);
  const meetingRateLabel = formatNullableRate(meetingRate);
  const winRateLabel = formatNullableRate(winRate);
  const topService = servicesData[0];
  const topCity = citiesData[0];

  const primaryKpis = [
    {
      label: "Oportunidades",
      value: total,
      detail: `${summary?.newOpportunities ?? 0} novas · ${summary?.contactReady ?? 0} prontas`,
      icon: Target,
      tone: "blue"
    },
    {
      label: "Score médio",
      value: summary?.averageScore ?? 0,
      detail: "qualidade média da base",
      icon: TrendingUp,
      tone: "violet"
    },
    {
      label: "Empresas sem site",
      value: summary?.companiesWithoutWebsite ?? 0,
      detail: `${summary?.opportunitiesWithoutContact ?? 0} oportunidades sem contato`,
      icon: Globe2,
      tone: "yellow"
    },
    {
      label: "Vendas ganhas",
      value: summary?.won ?? 0,
      detail: `${formatCurrency(summary?.wonValue)} em propostas ganhas`,
      icon: Trophy,
      tone: "green"
    }
  ] as const;

  const journey = [
    { label: "Contatadas", value: summary?.contacted ?? 0, icon: MessageSquare },
    { label: "Responderam", value: summary?.replied ?? 0, icon: Reply },
    { label: "Reuniões", value: summary?.meetings ?? 0, icon: CalendarCheck },
    { label: "Propostas", value: summary?.proposals ?? 0, icon: FileText },
    { label: "Ganhas", value: summary?.won ?? 0, icon: Trophy },
    { label: "Perdidas", value: summary?.lost ?? 0, icon: FileText }
  ];

  return (
    <main className="page dashboard-page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Visão executiva</span>
          <h1>Dashboard</h1>
          <p>Acompanhe o que merece atenção e onde sua prospecção está avançando.</p>
        </div>
        <button type="button" className="btn" onClick={refreshAll} disabled={isRefreshing}>
          <RefreshCw size={15} className={isRefreshing ? "spin-icon" : ""} />
          Atualizar dados
        </button>
      </div>

      <section className="dashboard-hero">
        <div className="dashboard-hero-content">
          <span className="dashboard-hero-kicker"><Zap size={14} /> Pulso comercial</span>
          <h2>
            {summary?.veryHighOpportunities
              ? `${summary.veryHighOpportunities} oportunidades quentes esperando o próximo passo.`
              : "Seu pipeline começa com uma boa pesquisa."}
          </h2>
          <p>
            {hasData
              ? `${contactRate}% da sua base já recebeu contato. Resposta: ${responseRateLabel} Foque nas contas com maior score para acelerar conversões.`
              : "Descubra empresas, analise sinais digitais e transforme os melhores resultados em conversas comerciais."}
          </p>
          <div className="dashboard-hero-actions">
            <Link className="btn dashboard-primary-action" to="/app/opportunities">
              <Target size={16} /> Ver prioridades <ArrowRight size={15} />
            </Link>
            <Link className="btn dashboard-secondary-action" to="/app/searches/new">
              <Plus size={16} /> Nova pesquisa
            </Link>
          </div>
        </div>
        <div className="dashboard-score-panel">
          <div className="dashboard-score-ring">
            <strong>{summary?.averageScore ?? 0}</strong>
            <span>score médio</span>
          </div>
          <div className="dashboard-score-copy">
            <span>Qualidade do pipeline</span>
            <strong>{(summary?.averageScore ?? 0) >= 75 ? "Excelente" : (summary?.averageScore ?? 0) >= 55 ? "Promissora" : "Em construção"}</strong>
          </div>
        </div>
        <Sparkles className="dashboard-hero-spark dashboard-hero-spark-one" size={22} />
        <Sparkles className="dashboard-hero-spark dashboard-hero-spark-two" size={15} />
      </section>

      <section className="dashboard-kpi-grid" aria-label="Indicadores principais">
        {primaryKpis.map(({ label, value, detail, icon: Icon, tone }) => (
          <article key={label} className={`dashboard-kpi-card dashboard-kpi-${tone}`}>
            <div className="dashboard-kpi-top">
              <span className="dashboard-kpi-icon"><Icon size={17} /></span>
              <span className="dashboard-kpi-label">{label}</span>
            </div>
            <strong>{value.toLocaleString("pt-BR")}</strong>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      {!hasData ? (
        <section className="card dashboard-empty-card">
          <EmptyState
            title="Seu dashboard está pronto para ganhar vida"
            description="Crie uma pesquisa para descobrir empresas e começar a construir seu pipeline."
            action={<Link className="btn btn-primary" to="/app/searches/new"><Search size={15} /> Criar primeira pesquisa</Link>}
          />
        </section>
      ) : (
        <>
          <section className="card commercial-journey-card">
            <div className="card-header dashboard-card-heading">
              <div>
                <span className="eyebrow">Conversão</span>
                <h2>Jornada comercial</h2>
              </div>
              <span className="dashboard-header-note">{formatCurrency(summary?.totalProposalValue)} em propostas</span>
            </div>
            <div className="commercial-journey">
              {journey.map(({ label, value, icon: Icon }, index) => (
                <div key={label} className="journey-step">
                  <div className="journey-step-top">
                    <span><Icon size={15} /></span>
                    {index < journey.length - 1 ? <ArrowRight size={14} className="journey-arrow" /> : null}
                  </div>
                  <strong>{value.toLocaleString("pt-BR")}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="dashboard-content-grid dashboard-content-primary">
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Pipeline</span><h2>Funil de vendas</h2></div>
                <Link to="/app/crm">Abrir CRM <ArrowRight size={14} /></Link>
              </div>
              <div className="card-body">
                <HorizontalBarChart data={funnelData} height={300} />
              </div>
            </section>

            <section className="card dashboard-insight-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Leitura rápida</span><h2>Onde está o potencial</h2></div>
              </div>
              <div className="dashboard-insight-list">
                <div className="dashboard-insight-item">
                  <span className="metric-icon metric-icon-violet"><Sparkles size={17} /></span>
                  <div><span>Serviço mais recomendado</span><strong>{topService?.label ?? "Sem dados"}</strong></div>
                  <b>{topService?.count ?? 0}</b>
                </div>
                <div className="dashboard-insight-item">
                  <span className="metric-icon metric-icon-blue"><Building2 size={17} /></span>
                  <div><span>Região com mais oportunidades</span><strong>{topCity?.label ?? "Sem dados"}</strong></div>
                  <b>{topCity?.count ?? 0}</b>
                </div>
                <div className="dashboard-insight-item">
                  <span className="metric-icon metric-icon-yellow"><Globe2 size={17} /></span>
                  <div><span>Empresas sem presença digital</span><strong>Abordagem prioritária</strong></div>
                  <b>{summary?.companiesWithoutWebsite ?? 0}</b>
                </div>
                <div className="dashboard-insight-item">
                  <span className="metric-icon metric-icon-yellow"><CalendarCheck size={17} /></span>
                  <div><span>Follow-ups atrasados</span><strong>Precisam de atenção</strong></div>
                  <b>{summary?.overdueFollowUps ?? 0}</b>
                </div>
              </div>
              <div className="dashboard-conversion-summary">
                <div><span>Contato</span><strong>{contactRate}%</strong></div>
                <div><span>Resposta</span><strong>{responseRateLabel}</strong></div>
                <div><span>Reunião</span><strong>{meetingRateLabel}</strong></div>
                <div><span>Fechamento</span><strong>{winRateLabel}</strong></div>
              </div>
            </section>
          </div>

          <div className="dashboard-content-grid dashboard-content-secondary">
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Demanda</span><h2>Serviços recomendados</h2></div>
              </div>
              <div className="card-body"><HorizontalBarChart data={servicesData} height={255} color="#4a3aa7" /></div>
            </section>
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Geografia</span><h2>Principais cidades</h2></div>
              </div>
              <div className="card-body"><HorizontalBarChart data={citiesData} height={255} color="#0c8f68" valueLabel="Empresas" /></div>
            </section>
          </div>

          <section className="card dashboard-activity-card">
            <div className="card-header dashboard-card-heading">
              <div><span className="eyebrow">Movimentações</span><h2>Atividades recentes</h2></div>
              <Link to="/app/crm">Ver pipeline <ArrowRight size={14} /></Link>
            </div>
            {(activitiesQuery.data ?? []).length === 0 ? (
              <EmptyState title="Sem atividades registradas" description="As movimentações do CRM aparecerão aqui." />
            ) : (
              <div className="dashboard-activity-list">
                {(activitiesQuery.data ?? []).slice(0, 6).map((activity) => (
                  <article key={activity.id} className="dashboard-activity-item">
                    <span className="activity-marker" />
                    <div>
                      <strong>{activity.companyName}</strong>
                      <p>{activity.title}</p>
                    </div>
                    <span>{ACTIVITY_TYPE_LABELS[activity.type]}</span>
                    <time dateTime={activity.createdAt}>{formatDateTime(activity.createdAt)}</time>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
