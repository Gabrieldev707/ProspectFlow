import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Play, Target, XCircle } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  type CompanyDTO,
  type PaginatedDTO,
  type SearchDTO
} from "@prospectflow/shared";
import { SearchStatusBadge } from "../components/badges.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { SEARCH_STATUS_LABELS, formatDateTime } from "../lib/labels.js";

const PIPELINE_STEPS = [
  "Coletando empresas",
  "Removendo duplicadas",
  "Verificando sites",
  "Analisando presença digital",
  "Calculando oportunidades",
  "Preparando resultados"
];

export function SearchDetailPage() {
  const { searchId = "" } = useParams();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  const searchQuery = useQuery({
    queryKey: ["search", searchId],
    queryFn: async () => (await api.get<SearchDTO>(`/searches/${searchId}`)).data,
    refetchInterval: (query) =>
      query.state.data?.status === "RUNNING" || query.state.data?.status === "QUEUED"
        ? 2500
        : false
  });

  const companiesQuery = useQuery({
    queryKey: ["search-companies", searchId, page],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
          params: { searchId, page, perPage: 10 }
        })
      ).data,
    enabled: Boolean(searchId)
  });

  const actionMutation = useMutation({
    mutationFn: async (action: "run" | "cancel" | "retry") => {
      await api.post(`/searches/${searchId}/${action}`);
    },
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["search", searchId] });
      void queryClient.invalidateQueries({ queryKey: ["credits"] });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const search = searchQuery.data;

  if (searchQuery.isLoading) {
    return (
      <main className="page">
        <LoadingState />
      </main>
    );
  }

  if (searchQuery.isError || !search) {
    return (
      <main className="page">
        <ErrorState
          message={apiErrorMessage(searchQuery.error)}
          onRetry={() => void searchQuery.refetch()}
        />
      </main>
    );
  }

  const isActive = search.status === "RUNNING" || search.status === "QUEUED";
  const progress =
    search.totalCompanies > 0
      ? Math.round((search.processedCompanies / search.totalCompanies) * 100)
      : search.status === "COMPLETED"
        ? 100
        : 0;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <Link to="/app/searches" className="muted small">
            <ArrowLeft size={13} style={{ verticalAlign: "-2px" }} /> Pesquisas
          </Link>
          <h1 style={{ marginTop: 6 }}>{search.name}</h1>
          <p>
            {search.niche} · {search.city}
            {search.district ? ` (${search.district})` : ""}, {search.state} · raio{" "}
            {search.radiusKm} km
          </p>
        </div>
        <div className="inline-actions">
          <SearchStatusBadge status={search.status} />
          {(search.status === "DRAFT" || search.status === "COMPLETED") && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => actionMutation.mutate("run")}
            >
              <Play size={14} />
              {search.status === "COMPLETED" ? "Executar novamente" : "Executar"}
            </button>
          )}
          {isActive && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => actionMutation.mutate("cancel")}
            >
              <XCircle size={14} />
              Cancelar
            </button>
          )}
          {(search.status === "FAILED" || search.status === "CANCELLED") && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => actionMutation.mutate("retry")}
            >
              Reprocessar
            </button>
          )}
        </div>
      </div>

      {actionError ? <div className="alert-error">{actionError}</div> : null}
      {search.status === "FAILED" ? (
        <div className="alert-error">
          {search.errorMessage ??
            "A pesquisa falhou. Tente reprocessar ou verifique os créditos disponíveis."}
        </div>
      ) : null}

      <div className="source-banner">
        {search.isDemoData ? (
          <>
            <span className="badge badge-yellow">Dados de demonstração</span>
            <span className="muted small">
              Fonte: provider de testes — estes resultados não representam empresas
              reais e ficam fora dos insights.
            </span>
          </>
        ) : (
          <>
            <span className="badge badge-green">Resultados reais</span>
            <span className="muted small">
              Fonte:{" "}
              {search.dataSource === "GEOAPIFY"
                ? "Geoapify · dados © OpenStreetMap contributors"
                : "Google Places"}
              {search.collectedAt
                ? ` · Coletado em: ${formatDateTime(search.collectedAt)}`
                : ""}
            </span>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Progresso</h2>
          <span className="muted small">
            {search.processedCompanies}/{search.totalCompanies} empresas ·{" "}
            {SEARCH_STATUS_LABELS[search.status]}
          </span>
        </div>
        <div className="card-body section-stack">
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          {isActive ? (
            <div className="check-list">
              {PIPELINE_STEPS.map((step, index) => {
                const stepProgress = (index / PIPELINE_STEPS.length) * 100;
                const done = progress > stepProgress;
                return (
                  <div key={step} className={`check-item ${done ? "ok" : ""}`}>
                    {done ? "✓" : "•"} {step}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Empresas encontradas</h2>
          <Link
            to={`/app/opportunities?searchId=${search.id}`}
            className="btn btn-sm"
          >
            <Target size={14} />
            Ver oportunidades
          </Link>
        </div>
        {companiesQuery.isLoading ? (
          <LoadingState />
        ) : !companiesQuery.data || companiesQuery.data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma empresa ainda"
            description={
              isActive
                ? "A coleta está em andamento..."
                : "Execute a pesquisa para coletar empresas."
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Segmento</th>
                    <th>Bairro</th>
                    <th>Nota</th>
                    <th>Avaliações</th>
                    <th>Site</th>
                    <th>Adicionada</th>
                  </tr>
                </thead>
                <tbody>
                  {companiesQuery.data.items.map((company) => (
                    <tr key={company.id}>
                      <td>
                        <Link className="row-link" to={`/app/companies/${company.id}`}>
                          {company.name}
                        </Link>
                      </td>
                      <td>{company.category ?? "—"}</td>
                      <td>{company.district ?? "—"}</td>
                      <td>{company.rating?.toFixed(1) ?? "—"}</td>
                      <td>{company.reviewsCount ?? "—"}</td>
                      <td>
                        {company.websiteUrl ? (
                          <span className="badge badge-green">Sim</span>
                        ) : (
                          <span className="badge badge-red">Não</span>
                        )}
                      </td>
                      <td className="muted">{formatDateTime(company.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={companiesQuery.data.page}
              totalPages={companiesQuery.data.totalPages}
              total={companiesQuery.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </main>
  );
}
