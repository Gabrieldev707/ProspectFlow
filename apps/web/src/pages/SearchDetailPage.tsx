import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock3,
  Database,
  Globe2,
  MapPin,
  Play,
  Target,
  XCircle
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { CompanyDTO, PaginatedDTO, SearchDTO } from "@prospectflow/shared";
import { SearchStatusBadge } from "../components/badges.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { SEARCH_STATUS_LABELS, formatDateTime } from "../lib/labels.js";
import "../styles/polish.css";

const PIPELINE_STEPS = [
  "Coletando empresas",
  "Removendo duplicadas",
  "Verificando sites",
  "Analisando presença digital",
  "Calculando oportunidades",
  "Preparando resultados"
] as const;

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
    return <main className="page"><LoadingState label="Carregando pesquisa..." /></main>;
  }

  if (searchQuery.isError || !search) {
    return <main className="page"><ErrorState message={apiErrorMessage(searchQuery.error)} onRetry={() => void searchQuery.refetch()} /></main>;
  }

  const isActive = search.status === "RUNNING" || search.status === "QUEUED";
  const progress = Math.min(
    100,
    search.totalCompanies > 0
      ? Math.round((search.processedCompanies / search.totalCompanies) * 100)
      : search.status === "COMPLETED"
        ? 100
        : 0
  );
  const sourceLabel = search.isDemoData
    ? "Dados de demonstração"
    : search.providerName || search.dataSource.replaceAll("_", " ");

  return (
    <main className="page search-detail-page">
      <div className="page-header page-header-featured">
        <div className="title-with-back">
          <Link to="/app/searches" className="back-button" aria-label="Voltar para pesquisas"><ArrowLeft size={18} /></Link>
          <div>
            <span className="eyebrow">Execução de pesquisa</span>
            <h1>{search.name}</h1>
            <p>{search.niche} · {search.city}{search.district ? ` · ${search.district}` : ""} · raio de {search.radiusKm} km</p>
          </div>
        </div>
        <div className="inline-actions search-detail-actions">
          <SearchStatusBadge status={search.status} />
          {(search.status === "DRAFT" || search.status === "COMPLETED") ? (
            <button type="button" className="btn btn-primary" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate("run")}><Play size={14} />{search.status === "COMPLETED" ? "Executar novamente" : "Executar pesquisa"}</button>
          ) : null}
          {isActive ? <button type="button" className="btn btn-danger" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate("cancel")}><XCircle size={14} />Cancelar coleta</button> : null}
          {(search.status === "FAILED" || search.status === "CANCELLED") ? <button type="button" className="btn" disabled={actionMutation.isPending} onClick={() => actionMutation.mutate("retry")}>Reprocessar</button> : null}
        </div>
      </div>

      {actionError ? <div className="alert-error" role="alert">{actionError}</div> : null}
      {search.status === "FAILED" ? <div className="alert-error" role="alert">{search.errorMessage ?? "A pesquisa falhou. Tente reprocessar ou revise a configuração do provedor."}</div> : null}

      <section className={`search-source-banner ${search.isDemoData ? "is-demo" : "is-real"}`}>
        <span>{search.isDemoData ? <Database size={17} /> : <Globe2 size={17} />}</span>
        <div><strong>{sourceLabel}</strong><p>{search.isDemoData ? "Estes registros ficam fora dos indicadores comerciais." : `Dados reais${search.collectedAt ? ` · coletados em ${formatDateTime(search.collectedAt)}` : ""}.`}</p></div>
        <span className={`badge ${search.isDemoData ? "badge-yellow" : "badge-green"}`}>{search.isDemoData ? "Demonstração" : "Fonte real"}</span>
      </section>

      <section className="search-detail-kpis" aria-label="Resumo da pesquisa">
        <article><span className="metric-icon metric-icon-blue"><Building2 size={17} /></span><div><span>Encontradas</span><strong>{search.totalCompanies}</strong><small>empresas nesta execução</small></div></article>
        <article><span className="metric-icon metric-icon-violet"><CheckCircle2 size={17} /></span><div><span>Processadas</span><strong>{search.processedCompanies}</strong><small>{progress}% da coleta</small></div></article>
        <article><span className="metric-icon metric-icon-yellow"><Clock3 size={17} /></span><div><span>Situação</span><strong>{SEARCH_STATUS_LABELS[search.status]}</strong><small>{isActive ? "atualização automática ativa" : "último estado registrado"}</small></div></article>
        <article><span className="metric-icon metric-icon-green"><MapPin size={17} /></span><div><span>Região</span><strong>{search.city}</strong><small>{search.district || search.state}</small></div></article>
      </section>

      <section className="card search-progress-card">
        <div className="search-progress-heading">
          <div><span className="eyebrow">Pipeline da coleta</span><h2>{isActive ? "Pesquisa em processamento" : progress === 100 ? "Processamento concluído" : "Progresso registrado"}</h2></div>
          <strong>{progress}%</strong>
        </div>
        <div className="search-progress-track" aria-label={`${progress}% processado`}><span style={{ width: `${progress}%` }} /></div>
        <div className="search-pipeline-steps">
          {PIPELINE_STEPS.map((step, index) => {
            const done = progress >= ((index + 1) / PIPELINE_STEPS.length) * 100;
            const current = !done && progress >= (index / PIPELINE_STEPS.length) * 100 && isActive;
            return <div key={step} className={done ? "is-done" : current ? "is-current" : ""}><span>{done ? <CheckCircle2 size={14} /> : index + 1}</span><strong>{step}</strong></div>;
          })}
        </div>
      </section>

      <section className="card search-results-card">
        <div className="card-header companies-card-header">
          <div><h2>Empresas encontradas</h2><p className="muted small">{companiesQuery.data ? `${companiesQuery.data.total} registros vinculados` : "Atualizando resultados..."}</p></div>
          <Link to={`/app/opportunities?searchId=${search.id}`} className="btn btn-primary btn-sm"><Target size={14} />Ver oportunidades</Link>
        </div>
        {companiesQuery.isLoading ? <LoadingState /> : companiesQuery.isError ? <ErrorState message={apiErrorMessage(companiesQuery.error)} onRetry={() => void companiesQuery.refetch()} /> : !companiesQuery.data || companiesQuery.data.items.length === 0 ? (
          <EmptyState title="Nenhuma empresa disponível" description={isActive ? "A coleta está em andamento; os resultados aparecerão automaticamente." : "Execute a pesquisa para coletar empresas."} />
        ) : (
          <>
            <div className="table-wrap"><table className="table search-detail-table"><thead><tr><th>Empresa</th><th>Segmento</th><th>Localização</th><th>Reputação</th><th>Presença digital</th><th>Adicionada</th></tr></thead><tbody>{companiesQuery.data.items.map((company) => (
              <tr key={company.id}><td><Link className="row-link" to={`/app/companies/${company.id}`}>{company.name}</Link></td><td>{company.category ?? "Não informado"}</td><td>{[company.district, company.city].filter(Boolean).join(" · ") || "Não informada"}</td><td>{company.rating?.toFixed(1) ?? "—"} <span className="muted small">({company.reviewsCount ?? 0})</span></td><td>{company.websiteUrl ? <span className="badge badge-green">Site encontrado</span> : <span className="badge badge-red">Sem site</span>}</td><td className="muted">{formatDateTime(company.createdAt)}</td></tr>
            ))}</tbody></table></div>
            <Pagination page={companiesQuery.data.page} totalPages={companiesQuery.data.totalPages} total={companiesQuery.data.total} onPageChange={setPage} />
          </>
        )}
      </section>
    </main>
  );
}
