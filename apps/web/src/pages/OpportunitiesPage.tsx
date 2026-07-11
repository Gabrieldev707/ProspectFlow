import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownUp,
  ArrowUpRight,
  Flame,
  Globe2,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Target
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  OpportunityPriority,
  OpportunityStatus,
  RecommendedService,
  type OpportunityDTO,
  type PaginatedDTO
} from "@prospectflow/shared";
import {
  PriorityBadge,
  ScoreBadge,
  ServiceBadge
} from "../components/badges.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import {
  formatCurrencyRange,
  OPPORTUNITY_STATUS_LABELS,
  SERVICE_LABELS
} from "../lib/labels.js";

interface Filters {
  search: string;
  status: string;
  priority: string;
  recommendedService: string;
  hasWebsite: string;
  favorite: boolean;
  minScore: string;
  sortBy: "score" | "createdAt" | "name";
  sortOrder: "asc" | "desc";
}

const INITIAL_FILTERS: Filters = {
  search: "",
  status: "",
  priority: "",
  recommendedService: "",
  hasWebsite: "",
  favorite: false,
  minScore: "",
  sortBy: "score",
  sortOrder: "desc"
};

export function OpportunitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchId = searchParams.get("searchId") ?? "";
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(filters.search);
  const queryClient = useQueryClient();

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const opportunitiesQuery = useQuery({
    queryKey: ["opportunities", { ...filters, search: deferredSearch }, page, searchId],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<OpportunityDTO>>("/opportunities", {
          params: {
            page,
            perPage: 20,
            search: deferredSearch || undefined,
            status: filters.status || undefined,
            priority: filters.priority || undefined,
            recommendedService: filters.recommendedService || undefined,
            hasWebsite: filters.hasWebsite || undefined,
            favorite: filters.favorite ? true : undefined,
            minScore: filters.minScore || undefined,
            searchId: searchId || undefined,
            sortBy: filters.sortBy,
            sortOrder: filters.sortOrder
          }
        })
      ).data
  });

  const favoriteMutation = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<OpportunityDTO>(`/opportunities/${id}/favorite`)).data,
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OpportunityStatus }) =>
      (await api.patch<OpportunityDTO>(`/opportunities/${id}`, { status })).data,
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
      void queryClient.invalidateQueries({ queryKey: ["crm-board"] });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const data = opportunitiesQuery.data;
  const pageItems = data?.items ?? [];
  const hotCount = pageItems.filter((item) => item.score >= 75).length;
  const noWebsiteCount = pageItems.filter((item) => !item.company.websiteUrl).length;
  const favoriteCount = pageItems.filter((item) => item.favorite).length;
  const averageScore = pageItems.length
    ? Math.round(pageItems.reduce((sum, item) => sum + item.score, 0) / pageItems.length)
    : 0;
  const filtersActive =
    searchId !== "" ||
    filters.search !== "" ||
    filters.status !== "" ||
    filters.priority !== "" ||
    filters.recommendedService !== "" ||
    filters.hasWebsite !== "" ||
    filters.favorite ||
    filters.minScore !== "" ||
    filters.sortBy !== "score" ||
    filters.sortOrder !== "desc";

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSearchParams({});
    setPage(1);
  };

  return (
    <main className="page opportunities-page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Inteligência comercial</span>
          <h1>Oportunidades</h1>
          <p>Priorize empresas com maior chance de contratar seus serviços.</p>
        </div>
        <Link className="btn btn-primary" to="/app/searches/new">
          <Search size={16} />
          Buscar novas empresas
        </Link>
      </div>

      <section className="metric-strip" aria-label="Resumo das oportunidades">
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-blue"><Target size={17} /></span>
          <div><strong>{data?.total ?? "—"}</strong><span>Oportunidades encontradas</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-violet"><Flame size={17} /></span>
          <div><strong>{hotCount}</strong><span>Score alto nesta página</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-yellow"><Sparkles size={17} /></span>
          <div><strong>{noWebsiteCount}</strong><span>Oportunidades sem site</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-green"><Star size={17} /></span>
          <div><strong>{favoriteCount}</strong><span>Favoritas nesta página · média {averageScore || "—"}</span></div>
        </div>
      </section>

      {searchId ? (
        <div className="context-banner">
          <Target size={16} />
          <span>Exibindo oportunidades de uma pesquisa específica.</span>
          <button type="button" onClick={() => setSearchParams({})}>Ver todas</button>
        </div>
      ) : null}

      {actionError ? <div className="alert-error" role="alert">{actionError}</div> : null}

      <section className="card opportunity-filter-card" aria-label="Filtros de oportunidades">
        <div className="card-body">
          <div className="opportunity-filter-main">
            <div className="field opportunity-search-field">
              <label htmlFor="f-search">Buscar oportunidade</label>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="f-search"
                  type="search"
                  className="input"
                  placeholder="Empresa, segmento ou cidade"
                  value={filters.search}
                  onChange={(event) => setFilter("search", event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="f-status">Etapa do funil</label>
              <select id="f-status" className="select" value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
                <option value="">Todas as etapas</option>
                {Object.values(OpportunityStatus).map((status) => <option key={status} value={status}>{OPPORTUNITY_STATUS_LABELS[status]}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-service">Serviço sugerido</label>
              <select id="f-service" className="select" value={filters.recommendedService} onChange={(event) => setFilter("recommendedService", event.target.value)}>
                <option value="">Todos os serviços</option>
                {Object.values(RecommendedService).map((service) => <option key={service} value={service}>{SERVICE_LABELS[service]}</option>)}
              </select>
            </div>
            <div className="field sort-field">
              <label htmlFor="f-sort">Ordenar por</label>
              <div className="sort-control">
                <select id="f-sort" className="select" value={filters.sortBy} onChange={(event) => setFilter("sortBy", event.target.value as Filters["sortBy"])}>
                  <option value="score">Maior score</option>
                  <option value="createdAt">Mais recentes</option>
                  <option value="name">Nome da empresa</option>
                </select>
                <button
                  type="button"
                  className="btn sort-direction"
                  aria-label={filters.sortOrder === "desc" ? "Ordem decrescente" : "Ordem crescente"}
                  title={filters.sortOrder === "desc" ? "Ordem decrescente" : "Ordem crescente"}
                  onClick={() => setFilter("sortOrder", filters.sortOrder === "desc" ? "asc" : "desc")}
                >
                  <ArrowDownUp size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="opportunity-quick-filters">
            <span>Filtros rápidos</span>
            <button type="button" className={filters.minScore === "75" ? "quick-filter active" : "quick-filter"} onClick={() => setFilter("minScore", filters.minScore === "75" ? "" : "75")}><Flame size={13} /> Score 75+</button>
            <button type="button" className={filters.priority === OpportunityPriority.VERY_HIGH ? "quick-filter active" : "quick-filter"} onClick={() => setFilter("priority", filters.priority === OpportunityPriority.VERY_HIGH ? "" : OpportunityPriority.VERY_HIGH)}><Target size={13} /> Prioridade muito alta</button>
            <button type="button" className={filters.hasWebsite === "false" ? "quick-filter active" : "quick-filter"} onClick={() => setFilter("hasWebsite", filters.hasWebsite === "false" ? "" : "false")}><Globe2 size={13} /> Sem site</button>
            <button type="button" className={filters.favorite ? "quick-filter active" : "quick-filter"} onClick={() => setFilter("favorite", !filters.favorite)}><Star size={13} /> Favoritas</button>
            <button type="button" className="clear-filter-button" onClick={clearFilters} disabled={!filtersActive}><RotateCcw size={13} /> Limpar tudo</button>
          </div>
        </div>
      </section>

      <section className="card opportunities-card">
        <div className="card-header companies-card-header">
          <div>
            <h2>Lista priorizada</h2>
            <p className="muted small">{data ? `${data.total.toLocaleString("pt-BR")} resultado${data.total === 1 ? "" : "s"}` : "Atualizando oportunidades..."}</p>
          </div>
          {opportunitiesQuery.isFetching && !opportunitiesQuery.isLoading ? <span className="sync-label"><span className="spinner spinner-sm" /> Atualizando</span> : null}
        </div>

        {opportunitiesQuery.isLoading ? (
          <LoadingState />
        ) : opportunitiesQuery.isError ? (
          <ErrorState message={apiErrorMessage(opportunitiesQuery.error)} onRetry={() => void opportunitiesQuery.refetch()} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma oportunidade encontrada"
            description={filtersActive ? "Ajuste os filtros para ampliar os resultados." : "Execute uma pesquisa para encontrar novas oportunidades."}
            action={filtersActive ? <button type="button" className="btn btn-sm" onClick={clearFilters}>Limpar filtros</button> : <Link className="btn btn-primary btn-sm" to="/app/searches/new">Nova pesquisa</Link>}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table opportunities-table">
                <thead>
                  <tr>
                    <th><span className="sr-only">Favorita</span></th>
                    <th>Empresa</th>
                    <th>Potencial</th>
                    <th>Recomendação</th>
                    <th>Contato e presença</th>
                    <th>Etapa</th>
                    <th><span className="sr-only">Abrir</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((opportunity) => {
                    const isFavoriting = favoriteMutation.isPending && favoriteMutation.variables === opportunity.id;
                    const isMoving = statusMutation.isPending && statusMutation.variables?.id === opportunity.id;
                    return (
                      <tr key={opportunity.id}>
                        <td>
                          <button
                            type="button"
                            className={opportunity.favorite ? "favorite-button active" : "favorite-button"}
                            aria-label={opportunity.favorite ? `Remover ${opportunity.company.name} dos favoritos` : `Favoritar ${opportunity.company.name}`}
                            title={opportunity.favorite ? "Remover dos favoritos" : "Favoritar"}
                            disabled={isFavoriting}
                            onClick={() => favoriteMutation.mutate(opportunity.id)}
                          ><Star size={16} fill={opportunity.favorite ? "currentColor" : "none"} /></button>
                        </td>
                        <td>
                          <div className="opportunity-company-cell">
                            <div className="company-avatar company-avatar-lg" aria-hidden="true">{opportunity.company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}</div>
                            <div>
                              <Link className="row-link opportunity-company-name" to={`/app/companies/${opportunity.companyId}`}>{opportunity.company.name}</Link>
                              <span>{opportunity.company.category ?? "Segmento não informado"}</span>
                              <small><MapPin size={12} /> {opportunity.company.city ?? "Local não informado"}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="potential-cell">
                            <ScoreBadge score={opportunity.score} />
                            <PriorityBadge priority={opportunity.priority} />
                          </div>
                        </td>
                        <td>
                          <div className="recommendation-cell">
                            <ServiceBadge service={opportunity.recommendedService} />
                            <span>{formatCurrencyRange(opportunity.estimatedTicketMin, opportunity.estimatedTicketMax)}</span>
                            {opportunity.reasons[0] ? <small title={opportunity.reasons[0]}>{opportunity.reasons[0]}</small> : null}
                          </div>
                        </td>
                        <td>
                          <div className="presence-cell">
                            <span className={opportunity.company.websiteUrl ? "presence-item ok" : "presence-item opportunity"}><Globe2 size={14} /> {opportunity.company.websiteUrl ? "Com site" : "Sem site"}</span>
                            {opportunity.company.phone ? <a href={`tel:${opportunity.company.phone}`}><Phone size={13} /> {opportunity.company.phone}</a> : null}
                            {opportunity.company.email ? <a href={`mailto:${opportunity.company.email}`}><Mail size={13} /> {opportunity.company.email}</a> : null}
                            {!opportunity.company.phone && !opportunity.company.email ? <span className="muted small">Contato não informado</span> : null}
                          </div>
                        </td>
                        <td>
                          <label className="sr-only" htmlFor={`opportunity-status-${opportunity.id}`}>Etapa de {opportunity.company.name}</label>
                          <select
                            id={`opportunity-status-${opportunity.id}`}
                            className="select opportunity-status-select"
                            value={opportunity.status}
                            disabled={isMoving}
                            onChange={(event) => statusMutation.mutate({ id: opportunity.id, status: event.target.value as OpportunityStatus })}
                          >
                            {Object.values(OpportunityStatus).map((status) => <option key={status} value={status}>{OPPORTUNITY_STATUS_LABELS[status]}</option>)}
                          </select>
                        </td>
                        <td>
                          <Link className="table-open-button" to={`/app/companies/${opportunity.companyId}`} aria-label={`Abrir detalhes de ${opportunity.company.name}`}><ArrowUpRight size={16} /></Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} />
          </>
        )}
      </section>
    </main>
  );
}
