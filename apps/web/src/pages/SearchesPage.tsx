import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Clock3,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  XCircle
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  SearchStatus,
  type PaginatedDTO,
  type SearchDTO
} from "@prospectflow/shared";
import { SearchStatusBadge } from "../components/badges.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { FilterPanel } from "../components/FilterPanel.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { formatDate, SEARCH_STATUS_LABELS } from "../lib/labels.js";

interface SearchDeletionResult {
  deletedSearch: true;
  deletedCompanies: number;
  preservedSharedCompanies: number;
}

export function SearchesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SearchDTO | null>(null);

  const searchesQuery = useQuery({
    queryKey: ["searches", page, status],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<SearchDTO>>("/searches", {
          params: { page, status: status || undefined }
        })
      ).data,
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (item) => item.status === SearchStatus.RUNNING || item.status === SearchStatus.QUEUED
      )
        ? 4000
        : false
  });

  const actionMutation = useMutation({
    mutationFn: async ({
      id,
      action
    }: {
      id: string;
      action: "run" | "cancel" | "retry" | "delete";
    }) => {
      if (action === "delete") {
        return (await api.delete<SearchDeletionResult>(`/searches/${id}`)).data;
      } else {
        await api.post(`/searches/${id}/${action}`);
        return null;
      }
    },
    onMutate: () => {
      setActionError(null);
      setActionSuccess(null);
    },
    onSuccess: (result, variables) => {
      if (variables.action === "delete" && result) {
        const removed = result.deletedCompanies;
        const preserved = result.preservedSharedCompanies;
        setActionSuccess(
          `Pesquisa excluída. ${removed} empresa${removed === 1 ? "" : "s"} exclusiva${removed === 1 ? "" : "s"} e seus dados foram removidos${
            preserved > 0
              ? `; ${preserved} empresa${preserved === 1 ? "" : "s"} compartilhada${preserved === 1 ? " foi preservada" : "s foram preservadas"}.`
              : "."
          }`
        );
      }
      setPendingDelete(null);
      void queryClient.invalidateQueries({ queryKey: ["searches"] });
      void queryClient.invalidateQueries({ queryKey: ["companies"] });
      void queryClient.invalidateQueries({ queryKey: ["opportunities"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["credits"] });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const data = searchesQuery.data;
  const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
  const visibleSearches = (data?.items ?? []).filter((item) =>
    normalizedSearch
      ? [item.name, item.niche, item.city, item.district].some((value) =>
          value?.toLocaleLowerCase("pt-BR").includes(normalizedSearch)
        )
      : true
  );
  const running = (data?.items ?? []).filter(
    (item) => item.status === SearchStatus.RUNNING || item.status === SearchStatus.QUEUED
  ).length;
  const completed = (data?.items ?? []).filter(
    (item) => item.status === SearchStatus.COMPLETED
  ).length;
  const companiesFound = (data?.items ?? []).reduce(
    (sum, item) => sum + item.totalCompanies,
    0
  );
  const filtersActive = Boolean(search || status);

  const clearFilters = () => {
    setSearch("");
    setStatus("");
    setPage(1);
  };

  return (
    <main className="page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Descoberta de mercado</span>
          <h1>Pesquisas</h1>
          <p>Encontre empresas por região e acompanhe cada coleta em tempo real.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/app/searches/new")}>
          <Plus size={16} />
          Nova pesquisa
        </button>
      </div>

      <section className="metric-strip searches-metrics" aria-label="Resumo das pesquisas">
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-blue"><Search size={17} /></span>
          <div><strong>{data?.total ?? "—"}</strong><span>Pesquisas criadas</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-yellow"><Clock3 size={17} /></span>
          <div><strong>{running}</strong><span>Em processamento</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-green"><CheckCircle2 size={17} /></span>
          <div><strong>{completed}</strong><span>Concluídas nesta página</span></div>
        </div>
        <div className="metric-strip-item">
          <span className="metric-icon metric-icon-violet"><Building2 size={17} /></span>
          <div><strong>{companiesFound}</strong><span>Empresas nesta página</span></div>
        </div>
      </section>

      {actionError ? <div className="alert-error" role="alert">{actionError}</div> : null}
      {actionSuccess ? <div className="alert-success" role="status"><CheckCircle2 size={16} />{actionSuccess}</div> : null}

      <FilterPanel
        compact
        title="Encontrar no histórico"
        description="Busque por contexto ou acompanhe um estado específico da coleta."
        activeCount={Number(Boolean(search)) + Number(Boolean(status))}
        resultLabel={`${visibleSearches.length} nesta página`}
        onClear={clearFilters}
        primary={
          <>
            <div className="field grow">
              <label htmlFor="searches-search">Buscar pesquisa</label>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="searches-search"
                  type="search"
                  className="input"
                  placeholder="Nome, nicho ou cidade"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="field filter-select-field">
              <label htmlFor="searches-status">Status</label>
              <select
                id="searches-status"
                className="select"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos os status</option>
                {Object.values(SearchStatus).map((itemStatus) => (
                  <option key={itemStatus} value={itemStatus}>{SEARCH_STATUS_LABELS[itemStatus]}</option>
                ))}
              </select>
            </div>
          </>
        }
      />

      <section className="card searches-card">
        <div className="card-header companies-card-header">
          <div>
            <h2>Histórico de pesquisas</h2>
            <p className="muted small">{visibleSearches.length} exibida{visibleSearches.length === 1 ? "" : "s"} nesta página</p>
          </div>
          {searchesQuery.isFetching && !searchesQuery.isLoading ? <span className="sync-label"><span className="spinner spinner-sm" /> Sincronizando</span> : null}
        </div>

        {searchesQuery.isLoading ? (
          <LoadingState />
        ) : searchesQuery.isError ? (
          <ErrorState message={apiErrorMessage(searchesQuery.error)} onRetry={() => void searchesQuery.refetch()} />
        ) : !data || visibleSearches.length === 0 ? (
          <EmptyState
            title={filtersActive ? "Nenhuma pesquisa com esses filtros" : "Nenhuma pesquisa criada"}
            description={filtersActive ? "Ajuste os filtros para encontrar outras pesquisas." : "Crie sua primeira pesquisa para descobrir oportunidades."}
            action={filtersActive ? (
              <button type="button" className="btn btn-sm" onClick={clearFilters}>Limpar filtros</button>
            ) : (
              <Link className="btn btn-primary btn-sm" to="/app/searches/new">Criar pesquisa</Link>
            )}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table searches-table">
                <thead>
                  <tr>
                    <th>Pesquisa</th>
                    <th>Local e nicho</th>
                    <th>Status</th>
                    <th>Progresso</th>
                    <th>Criada em</th>
                    <th><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSearches.map((item) => {
                    const progress = item.totalCompanies > 0
                      ? Math.round((item.processedCompanies / item.totalCompanies) * 100)
                      : item.status === SearchStatus.COMPLETED ? 100 : 0;
                    const isActing = actionMutation.isPending && actionMutation.variables?.id === item.id;
                    const isRadarSearch = item.name.startsWith("Radar:");

                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="search-name-cell">
                            <span className="search-icon"><Search size={16} /></span>
                            <div>
                              <Link className="row-link company-name" to={`/app/searches/${item.id}`}>{item.name}</Link>
                              <span>{item.isDemoData ? "Dados de demonstração" : item.providerName}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="search-context">
                            <strong>{item.niche}</strong>
                            <span><MapPin size={13} /> {item.city}{item.district ? ` · ${item.district}` : ""}</span>
                          </div>
                        </td>
                        <td><SearchStatusBadge status={item.status} /></td>
                        <td>
                          <div className="progress-cell">
                            <div className="progress-copy"><span>{item.processedCompanies}/{item.totalCompanies}</span><strong>{progress}%</strong></div>
                            <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
                          </div>
                        </td>
                        <td className="muted">{formatDate(item.createdAt)}</td>
                        <td>
                          <div className="inline-actions search-actions">
                            {!isRadarSearch && (item.status === SearchStatus.DRAFT || item.status === SearchStatus.COMPLETED) ? (
                              <button type="button" className="btn-icon btn" aria-label={`Executar ${item.name}`} title="Executar" disabled={isActing} onClick={() => actionMutation.mutate({ id: item.id, action: "run" })}><Play size={15} /></button>
                            ) : null}
                            {(item.status === SearchStatus.QUEUED || item.status === SearchStatus.RUNNING) ? (
                              <button type="button" className="btn-icon btn" aria-label={`Cancelar ${item.name}`} title="Cancelar" disabled={isActing} onClick={() => actionMutation.mutate({ id: item.id, action: "cancel" })}><XCircle size={15} /></button>
                            ) : null}
                            {!isRadarSearch && (item.status === SearchStatus.FAILED || item.status === SearchStatus.CANCELLED) ? (
                              <button type="button" className="btn-icon btn" aria-label={`Reprocessar ${item.name}`} title="Reprocessar" disabled={isActing} onClick={() => actionMutation.mutate({ id: item.id, action: "retry" })}><RotateCcw size={15} /></button>
                            ) : null}
                            {item.status !== SearchStatus.RUNNING && item.status !== SearchStatus.QUEUED ? (
                              <button
                                type="button"
                                className="btn-icon btn"
                                aria-label={`Excluir ${item.name}`}
                                title="Excluir"
                                disabled={isActing}
                                onClick={() => setPendingDelete(item)}
                              ><Trash2 size={15} /></button>
                            ) : null}
                          </div>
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

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Excluir esta pesquisa?"
        description={pendingDelete ? `A pesquisa “${pendingDelete.name}”, suas empresas exclusivas, oportunidades, análises, atividades de CRM e propostas serão removidas permanentemente. Empresas usadas em outras pesquisas serão preservadas. O extrato de créditos continuará disponível para auditoria.` : ""}
        confirmLabel="Excluir pesquisa"
        tone="danger"
        consequence="A exclusão dos dados exclusivos desta pesquisa não poderá ser desfeita."
        loading={
          actionMutation.isPending &&
          actionMutation.variables?.action === "delete" &&
          actionMutation.variables.id === pendingDelete?.id
        }
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            actionMutation.mutate({ id: pendingDelete.id, action: "delete" });
          }
        }}
      />
    </main>
  );
}
