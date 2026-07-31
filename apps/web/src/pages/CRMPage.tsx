import {
  ArrowRight,
  CheckCircle2,
  Filter,
  Flame,
  RefreshCw,
  Search,
  Target,
  Trophy
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  OpportunityStatus,
  type OpportunityDTO
} from "@prospectflow/shared";
import { ScoreBadge, ServiceBadge } from "../components/badges.js";
import { FilterPanel } from "../components/FilterPanel.js";
import { StatusTransitionDialog } from "../components/StatusTransitionDialog.js";
import { ErrorState, LoadingState } from "../components/states.js";
import { useCRMBoard } from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import { OPPORTUNITY_STATUS_LABELS } from "../lib/labels.js";

export function CRMPage() {
  const [search, setSearch] = useState("");
  const [hideEmpty, setHideEmpty] = useState(false);
  const [selectedOpportunity, setSelectedOpportunity] = useState<OpportunityDTO | null>(null);

  const boardQuery = useCRMBoard();

  if (boardQuery.isLoading) {
    return (
      <main className="page page-wide">
        <LoadingState label="Carregando funil..." />
      </main>
    );
  }

  if (boardQuery.isError) {
    return (
      <main className="page page-wide">
        <ErrorState
          message={apiErrorMessage(boardQuery.error)}
          onRetry={() => void boardQuery.refetch()}
        />
      </main>
    );
  }

  const columns = boardQuery.data ?? [];
  const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
  const filteredColumns = columns
    .map((column) => ({
      ...column,
      opportunities: normalizedSearch
        ? column.opportunities.filter((opportunity) =>
            [
              opportunity.company.name,
              opportunity.company.category,
              opportunity.company.city
            ].some((value) =>
              value?.toLocaleLowerCase("pt-BR").includes(normalizedSearch)
            )
          )
        : column.opportunities
    }))
    .filter((column) => !hideEmpty || column.opportunities.length > 0);

  const totalOpportunities = columns.reduce((sum, column) => sum + column.total, 0);
  const won = columns.find((column) => column.status === OpportunityStatus.WON)?.total ?? 0;
  const active = columns
    .filter(
      (column) =>
        column.status !== OpportunityStatus.WON &&
        column.status !== OpportunityStatus.LOST
    )
    .reduce((sum, column) => sum + column.total, 0);
  const hotOpportunities = columns.reduce(
    (sum, column) =>
      sum + column.opportunities.filter((opportunity) => opportunity.score >= 75).length,
    0
  );

  return (
    <main className="page page-wide">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Pipeline comercial</span>
          <h1>CRM</h1>
          <p>Organize prioridades e avance cada oportunidade até o fechamento.</p>
        </div>
        <div className="inline-actions">
          <button
            type="button"
            className="btn"
            onClick={() => void boardQuery.refetch()}
            disabled={boardQuery.isFetching}
          >
            <RefreshCw size={15} className={boardQuery.isFetching ? "spin-icon" : ""} />
            Atualizar
          </button>
          <Link className="btn btn-primary" to="/app/opportunities">
            <Target size={16} />
            Ver oportunidades
          </Link>
        </div>
      </div>

      <section className="metric-strip" aria-label="Resumo do funil">
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-blue"><Target size={17} /></span>
          <div><strong>{totalOpportunities}</strong><span>No pipeline</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-violet"><Flame size={17} /></span>
          <div><strong>{hotOpportunities}</strong><span>Score acima de 75</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-yellow"><CheckCircle2 size={17} /></span>
          <div><strong>{active}</strong><span>Em andamento</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-green"><Trophy size={17} /></span>
          <div><strong>{won}</strong><span>Negócios ganhos</span></div>
        </div>
      </section>

      <FilterPanel
        compact
        title="Visualização do funil"
        description="Localize uma oportunidade ou reduza o quadro às etapas em uso."
        activeCount={Number(Boolean(search)) + Number(hideEmpty)}
        resultLabel={`${filteredColumns.reduce((sum, column) => sum + column.opportunities.length, 0)} exibidas`}
        onClear={() => {
          setSearch("");
          setHideEmpty(false);
        }}
        primary={
          <>
            <div className="field system-filter-search">
              <label htmlFor="crm-search">Buscar no CRM</label>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="crm-search"
                  className="input"
                  type="search"
                  placeholder="Empresa, segmento ou cidade"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <label className="system-filter-toggle" htmlFor="crm-hide-empty">
              <input
                id="crm-hide-empty"
                type="checkbox"
                checked={hideEmpty}
                onChange={(event) => setHideEmpty(event.target.checked)}
              />
              <span><Filter size={15} /> Ocultar etapas vazias</span>
            </label>
          </>
        }
      />

      <div className="kanban kanban-enhanced">
        {filteredColumns.map((column) => (
          <section
            key={column.status}
            className="kanban-col"
            data-status={column.status}
            aria-label={OPPORTUNITY_STATUS_LABELS[column.status]}
          >
            <div className="kanban-col-header">
              <div className="kanban-col-title">
                <span className="status-dot" />
                <span>{OPPORTUNITY_STATUS_LABELS[column.status]}</span>
              </div>
              <span className="count">{column.total}</span>
            </div>

            <div className="kanban-card-list">
              {column.opportunities.length === 0 ? (
                <div className="kanban-empty">
                  <span />
                  <p>{search ? "Nenhum resultado nesta etapa" : "Nenhuma oportunidade"}</p>
                </div>
              ) : (
                column.opportunities.map((opportunity) => {
                  return (
                    <article key={opportunity.id} className="kanban-card">
                      <div className="kanban-card-heading">
                        <div className="company-avatar" aria-hidden="true">
                          {opportunity.company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}
                        </div>
                        <div>
                          <Link
                            className="kanban-card-title row-link"
                            to={`/app/companies/${opportunity.companyId}`}
                          >
                            {opportunity.company.name}
                          </Link>
                          <p className="kanban-card-location">
                            {opportunity.company.category ?? "Segmento não informado"}
                            {opportunity.company.city ? ` · ${opportunity.company.city}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="kanban-card-meta">
                        <ScoreBadge score={opportunity.score} />
                        <ServiceBadge service={opportunity.recommendedService} />
                      </div>

                      <div className="kanban-card-footer">
                        <button type="button" className="btn btn-sm" onClick={() => setSelectedOpportunity(opportunity)}>
                          Mover etapa
                        </button>
                        <Link
                          className="kanban-open"
                          to={`/app/companies/${opportunity.companyId}`}
                          aria-label={`Abrir ${opportunity.company.name}`}
                        >
                          <ArrowRight size={15} />
                        </Link>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        ))}
      </div>
      <StatusTransitionDialog
        open={selectedOpportunity !== null}
        opportunity={selectedOpportunity}
        onClose={() => setSelectedOpportunity(null)}
      />
    </main>
  );
}
