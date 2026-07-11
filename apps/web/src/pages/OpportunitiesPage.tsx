import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  OpportunityPriority,
  OpportunityStatus,
  RecommendedService,
  type OpportunityDTO,
  type PaginatedDTO
} from "@prospectflow/shared";
import {
  OpportunityStatusBadge,
  PriorityBadge,
  ScoreBadge,
  ServiceBadge
} from "../components/badges.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import {
  OPPORTUNITY_STATUS_LABELS,
  PRIORITY_LABELS,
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
}

const INITIAL_FILTERS: Filters = {
  search: "",
  status: "",
  priority: "",
  recommendedService: "",
  hasWebsite: "",
  favorite: false,
  minScore: ""
};

export function OpportunitiesPage() {
  const [searchParams] = useSearchParams();
  const searchId = searchParams.get("searchId") ?? "";
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const opportunitiesQuery = useQuery({
    queryKey: ["opportunities", filters, page, searchId],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<OpportunityDTO>>("/opportunities", {
          params: {
            page,
            perPage: 20,
            search: filters.search || undefined,
            status: filters.status || undefined,
            priority: filters.priority || undefined,
            recommendedService: filters.recommendedService || undefined,
            hasWebsite: filters.hasWebsite || undefined,
            favorite: filters.favorite ? true : undefined,
            minScore: filters.minScore || undefined,
            searchId: searchId || undefined
          }
        })
      ).data
  });

  const favoriteMutation = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<OpportunityDTO>(`/opportunities/${id}/favorite`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
    }
  });

  const data = opportunitiesQuery.data;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Oportunidades</h1>
          <p>Empresas priorizadas pela chance de contratar seus serviços.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="filter-bar">
            <div className="field grow">
              <label htmlFor="f-search">Buscar</label>
              <input
                id="f-search"
                className="input"
                placeholder="Nome da empresa"
                value={filters.search}
                onChange={(event) => setFilter("search", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="f-status">Status</label>
              <select
                id="f-status"
                className="select"
                value={filters.status}
                onChange={(event) => setFilter("status", event.target.value)}
              >
                <option value="">Todos</option>
                {Object.values(OpportunityStatus).map((status) => (
                  <option key={status} value={status}>
                    {OPPORTUNITY_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-priority">Prioridade</label>
              <select
                id="f-priority"
                className="select"
                value={filters.priority}
                onChange={(event) => setFilter("priority", event.target.value)}
              >
                <option value="">Todas</option>
                {Object.values(OpportunityPriority).map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-service">Serviço</label>
              <select
                id="f-service"
                className="select"
                value={filters.recommendedService}
                onChange={(event) =>
                  setFilter("recommendedService", event.target.value)
                }
              >
                <option value="">Todos</option>
                {Object.values(RecommendedService).map((service) => (
                  <option key={service} value={service}>
                    {SERVICE_LABELS[service]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-website">Possui site</label>
              <select
                id="f-website"
                className="select"
                value={filters.hasWebsite}
                onChange={(event) => setFilter("hasWebsite", event.target.value)}
              >
                <option value="">Indiferente</option>
                <option value="false">Sem site</option>
                <option value="true">Com site</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-score">Score mínimo</label>
              <input
                id="f-score"
                type="number"
                className="input"
                min={0}
                max={100}
                style={{ width: 110 }}
                value={filters.minScore}
                onChange={(event) => setFilter("minScore", event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="f-fav">Favoritas</label>
              <button
                id="f-fav"
                type="button"
                className={`btn btn-sm ${filters.favorite ? "btn-primary" : ""}`}
                onClick={() => setFilter("favorite", !filters.favorite)}
              >
                <Star size={14} />
                {filters.favorite ? "Só favoritas" : "Todas"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        {opportunitiesQuery.isLoading ? (
          <LoadingState />
        ) : opportunitiesQuery.isError ? (
          <ErrorState
            message={apiErrorMessage(opportunitiesQuery.error)}
            onRetry={() => void opportunitiesQuery.refetch()}
          />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma oportunidade encontrada"
            description="Ajuste os filtros ou execute uma nova pesquisa."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th />
                    <th>Empresa</th>
                    <th>Segmento</th>
                    <th>Cidade</th>
                    <th>Nota</th>
                    <th>Aval.</th>
                    <th>Site</th>
                    <th>Score</th>
                    <th>Prioridade</th>
                    <th>Serviço sugerido</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((opportunity) => (
                    <tr key={opportunity.id}>
                      <td>
                        <button
                          type="button"
                          className="btn-icon btn"
                          title={
                            opportunity.favorite
                              ? "Remover dos favoritos"
                              : "Favoritar"
                          }
                          onClick={() => favoriteMutation.mutate(opportunity.id)}
                        >
                          <Star
                            size={15}
                            fill={opportunity.favorite ? "#eda100" : "none"}
                            color={opportunity.favorite ? "#eda100" : undefined}
                          />
                        </button>
                      </td>
                      <td>
                        <Link
                          className="row-link"
                          to={`/app/companies/${opportunity.companyId}`}
                        >
                          {opportunity.company.name}
                        </Link>
                      </td>
                      <td>{opportunity.company.category ?? "—"}</td>
                      <td>{opportunity.company.city ?? "—"}</td>
                      <td>{opportunity.company.rating?.toFixed(1) ?? "—"}</td>
                      <td>{opportunity.company.reviewsCount ?? "—"}</td>
                      <td>
                        {opportunity.company.websiteUrl ? (
                          <span className="badge badge-green">Sim</span>
                        ) : (
                          <span className="badge badge-red">Não</span>
                        )}
                      </td>
                      <td>
                        <ScoreBadge score={opportunity.score} />
                      </td>
                      <td>
                        <PriorityBadge priority={opportunity.priority} />
                      </td>
                      <td>
                        <ServiceBadge service={opportunity.recommendedService} />
                      </td>
                      <td>
                        <OpportunityStatusBadge status={opportunity.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </main>
  );
}
