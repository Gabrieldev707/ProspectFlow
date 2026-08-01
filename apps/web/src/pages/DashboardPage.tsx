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
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import {
  useDashboardCities,
  useDashboardFunnel,
  useDashboardServices,
  useDashboardSummary,
  useRecentActivities
} from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import { cityShares } from "../lib/city-share.js";
import {
  ACTIVITY_TYPE_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  SERVICE_LABELS,
  formatCurrency,
  formatDateTime
} from "../lib/labels.js";

const CHART = {
  series: "#2a78d6"
};

const PIPELINE_COLORS = [
  "#94a3b8",
  "#6d8db3",
  "#3f83c5",
  "#2474bf",
  "#5b5bd6",
  "#8b5cc7",
  "#d28a2f",
  "#23956b",
  "#c65b68"
];

const SERVICE_COLORS = ["#4f46a5", "#6b63cf", "#3383c5", "#18a17a", "#d79833", "#c75b73", "#7c8798"];

interface ChartDatum {
  /** Valor do enum usado no filtro da lista — a legenda leva ate ela. */
  key: string;
  label: string;
  count: number;
  color: string;
}

function shareOf(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

function PipelineDistribution({ data }: { data: ChartDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) {
    return <div className="dashboard-chart-empty">Nenhuma oportunidade distribuída no pipeline.</div>;
  }

  return (
    <div className="pipeline-distribution">
      <div className="pipeline-distribution-summary">
        <div><strong>{total.toLocaleString("pt-BR")}</strong><span>oportunidades mapeadas</span></div>
        <span>{data.length} etapas com movimentação</span>
      </div>
      <div className="pipeline-distribution-band" aria-label={`Distribuição de ${total} oportunidades`}>
        {data.map((item) => (
          <span
            key={item.label}
            title={`${item.label}: ${item.count} (${shareOf(item.count, total)}%)`}
            style={{ flexGrow: item.count, background: item.color }}
          />
        ))}
      </div>
      <div className="pipeline-stage-list">
        {data.map((item) => {
          const share = shareOf(item.count, total);
          return (
            <Link
              key={item.label}
              to={`/app/opportunities?status=${encodeURIComponent(item.key)}`}
              className="pipeline-stage-row"
              title={`Ver as ${item.count} oportunidades em ${item.label}`}
            >
              <span className="pipeline-stage-dot" style={{ background: item.color }} />
              <span>{item.label}</span>
              <div className="pipeline-stage-track"><span style={{ width: `${share}%`, background: item.color }} /></div>
              <strong>{item.count.toLocaleString("pt-BR")}</strong>
              <small>{share}%</small>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function ServiceDonutChart({ data }: { data: ChartDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) {
    return <div className="dashboard-chart-empty">Ainda não há recomendações de serviço.</div>;
  }

  let cursor = 0;
  const gradient = data.map((item) => {
    const start = cursor;
    cursor += (item.count / total) * 100;
    return `${item.color} ${start}% ${cursor}%`;
  }).join(", ");

  return (
    <div className="dashboard-donut-layout">
      <div className="dashboard-donut-chart">
        <div
          className="dashboard-css-donut"
          role="img"
          aria-label={`Distribuição de ${total} recomendações`}
          style={{ background: `conic-gradient(${gradient})` }}
        >
          <div><strong>{total}</strong><span>recomendações</span></div>
        </div>
      </div>
      {/* A legenda era texto morto: o gráfico mostrava onde está a demanda e
          não havia como chegar até ela. Cada linha agora abre a lista já
          filtrada por aquele serviço — que é a razão de olhar o gráfico. */}
      <div className="dashboard-chart-legend">
        {data.map((item) => (
          <Link
            key={item.label}
            to={`/app/opportunities?recommendedService=${encodeURIComponent(item.key)}`}
            className="dashboard-legend-row"
            title={`Ver as ${item.count} oportunidades de ${item.label}`}
          >
            <span className="dashboard-legend-dot" style={{ background: item.color }} />
            <span>{item.label}</span>
            <strong>{item.count}</strong>
            <small>{shareOf(item.count, total)}%</small>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * `baseTotal` é a base INTEIRA, não a soma das colunas desenhadas.
 *
 * A porcentagem era calculada sobre as 7 cidades exibidas e rotulada "da base".
 * Com a base em 9.335 e sete cidades somando 2.632, Manaus aparecia como "16%
 * da base" sendo 4,6% — o número certo para a pergunta errada. Enquanto a base
 * era pequena e concentrada os dois valores quase coincidiam; assim que a
 * prospecção virou nacional, a tela passou a mentir por um fator de três.
 */
function CityColumnChart({
  data,
  baseTotal
}: {
  data: { label: string; count: number }[];
  baseTotal: number;
}) {
  if (data.length === 0) {
    return <div className="dashboard-chart-empty">Nenhuma cidade disponível para comparação.</div>;
  }

  const max = Math.max(...data.map((item) => item.count), 1);
  const { slices, coveragePercent } = cityShares(data, baseTotal);

  return (
    <nav className="dashboard-city-bars" aria-label="Empresas por cidade — clique para filtrar">
      {slices.map((item, index) => (
        <Link
          key={item.label}
          to={`/app/opportunities?city=${encodeURIComponent(item.label)}`}
          className="dashboard-city-column"
          title={`Ver as ${item.count} empresas de ${item.label}`}
        >
          <strong>{item.count}</strong>
          <div className="dashboard-city-column-track">
            <span
              style={{
                height: `${Math.max(8, Math.round((item.count / max) * 100))}%`,
                background: index === 0 ? "#2a78d6" : index === 1 ? "#4c91d7" : "#83b5e5"
              }}
            />
          </div>
          <span>{item.label}</span>
          <small>{item.percentOfBase}% da base</small>
        </Link>
      ))}
      {/* Sem isto, sete colunas somando 28% pareceriam a base inteira. */}
      <p className="dashboard-chart-footnote">
        As {slices.length} maiores concentram {coveragePercent}% da base.
      </p>
    </nav>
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
    .filter((stage) => stage.count > 0)
    .map((stage, index) => ({
      key: stage.status,
      label: OPPORTUNITY_STATUS_LABELS[stage.status],
      count: stage.count,
      color: PIPELINE_COLORS[index % PIPELINE_COLORS.length] ?? CHART.series
    }));

  const servicesData = (servicesQuery.data ?? []).slice(0, 7).map((slice, index) => ({
    key: slice.service,
    label: SERVICE_LABELS[slice.service],
    count: slice.count,
    color: SERVICE_COLORS[index % SERVICE_COLORS.length] ?? CHART.series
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
  const responseRateLabel = responseRate === null ? "—" : `${responseRate}%`;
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
      // "sem contato" se lê como "sem meio de contato" — e a maioria tem
      // telefone. O número é de quem AINDA NÃO FOI ABORDADO.
      value: summary?.companiesWithoutWebsite ?? 0,
      detail: `${summary?.opportunitiesWithoutContact ?? 0} ainda não abordadas`,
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
    { label: "Base total", value: total, rateLabel: "100% da base", icon: Target },
    { label: "Contatadas", value: summary?.contacted ?? 0, rateLabel: `${contactRate}% da base`, icon: MessageSquare },
    { label: "Responderam", value: summary?.replied ?? 0, rateLabel: responseRate === null ? "Sem contatos ainda" : `${responseRate}% das contatadas`, icon: Reply },
    { label: "Reuniões", value: summary?.meetings ?? 0, rateLabel: meetingRate === null ? "Sem respostas ainda" : `${meetingRate}% das respostas`, icon: CalendarCheck },
    { label: "Propostas", value: summary?.proposals ?? 0, rateLabel: `${percentage(summary?.proposals ?? 0, summary?.meetings ?? 0)}% das reuniões`, icon: FileText },
    { label: "Ganhas", value: summary?.won ?? 0, rateLabel: winRate === null ? "Sem propostas ainda" : `${winRate}% das propostas`, icon: Trophy }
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
              ? `${contactRate}% da sua base já recebeu contato${responseRate === null ? "." : ` e ${responseRateLabel} responderam.`} Foque nas contas com maior score para acelerar conversões.`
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
                <h2>Da base ao fechamento</h2>
              </div>
              <div className="dashboard-header-metrics">
                <span>{formatCurrency(summary?.totalProposalValue)} em propostas</span>
                <span className="is-negative">{summary?.lost ?? 0} perdidas</span>
              </div>
            </div>
            <div className="commercial-journey">
              {journey.map(({ label, value, rateLabel, icon: Icon }, index) => (
                <div key={label} className="journey-step">
                  <div className="journey-step-top">
                    <span><Icon size={15} /></span>
                    {index < journey.length - 1 ? <ArrowRight size={14} className="journey-arrow" /> : null}
                  </div>
                  <strong>{value.toLocaleString("pt-BR")}</strong>
                  <span>{label}</span>
                  <small>{rateLabel}</small>
                </div>
              ))}
            </div>
          </section>

          <div className="dashboard-content-grid dashboard-content-primary">
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Pipeline atual</span><h2>Onde as oportunidades estão</h2></div>
                <Link to="/app/crm">Abrir CRM <ArrowRight size={14} /></Link>
              </div>
              <div className="card-body">
                <p className="dashboard-chart-description">A faixa mostra a participação de cada etapa na sua base. Use a lista para identificar acúmulos e gargalos.</p>
                <PipelineDistribution data={funnelData} />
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
              <Link className="dashboard-insight-footer" to="/app/opportunities">Priorizar oportunidades <ArrowRight size={14} /></Link>
            </section>
          </div>

          <div className="dashboard-content-grid dashboard-content-secondary">
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Mix de demanda</span><h2>Serviços recomendados</h2></div>
              </div>
              <div className="card-body">
                <p className="dashboard-chart-description">Participação de cada serviço nas oportunidades analisadas.</p>
                <ServiceDonutChart data={servicesData} />
              </div>
            </section>
            <section className="card dashboard-chart-card">
              <div className="card-header dashboard-card-heading">
                <div><span className="eyebrow">Cobertura geográfica</span><h2>Empresas por cidade</h2></div>
              </div>
              <div className="card-body">
                <p className="dashboard-chart-description">Compare o volume disponível e identifique onde sua prospecção está mais concentrada.</p>
                <CityColumnChart data={citiesData} baseTotal={total} />
              </div>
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
