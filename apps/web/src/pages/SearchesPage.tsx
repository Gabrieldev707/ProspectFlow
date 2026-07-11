import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Plus, RotateCcw, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type PaginatedDTO, type SearchDTO } from "@prospectflow/shared";
import { SearchStatusBadge } from "../components/badges.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { formatDate } from "../lib/labels.js";

export function SearchesPage() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);

  const searchesQuery = useQuery({
    queryKey: ["searches", page],
    queryFn: async () =>
      (await api.get<PaginatedDTO<SearchDTO>>("/searches", { params: { page } })).data,
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (item) => item.status === "RUNNING" || item.status === "QUEUED"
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
        await api.delete(`/searches/${id}`);
      } else {
        await api.post(`/searches/${id}/${action}`);
      }
    },
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["searches"] });
      void queryClient.invalidateQueries({ queryKey: ["credits"] });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const data = searchesQuery.data;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Pesquisas</h1>
          <p>Descubra empresas por cidade, região e nicho.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate("/app/searches/new")}
        >
          <Plus size={16} />
          Nova pesquisa
        </button>
      </div>

      {actionError ? <div className="alert-error">{actionError}</div> : null}

      <div className="card">
        {searchesQuery.isLoading ? (
          <LoadingState />
        ) : searchesQuery.isError ? (
          <ErrorState
            message={apiErrorMessage(searchesQuery.error)}
            onRetry={() => void searchesQuery.refetch()}
          />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma pesquisa criada"
            description="Crie sua primeira pesquisa para descobrir oportunidades."
            action={
              <Link className="btn btn-primary btn-sm" to="/app/searches/new">
                Criar pesquisa
              </Link>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pesquisa</th>
                    <th>Local</th>
                    <th>Nicho</th>
                    <th>Status</th>
                    <th>Progresso</th>
                    <th>Criada em</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((search) => {
                    const progress =
                      search.totalCompanies > 0
                        ? Math.round(
                            (search.processedCompanies / search.totalCompanies) * 100
                          )
                        : search.status === "COMPLETED"
                          ? 100
                          : 0;
                    return (
                      <tr key={search.id}>
                        <td>
                          <Link className="row-link" to={`/app/searches/${search.id}`}>
                            {search.name}
                          </Link>
                        </td>
                        <td>
                          {search.city}
                          {search.district ? ` · ${search.district}` : ""}
                        </td>
                        <td>{search.niche}</td>
                        <td>
                          <SearchStatusBadge status={search.status} />
                        </td>
                        <td style={{ minWidth: 140 }}>
                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="small muted">
                            {search.processedCompanies}/{search.totalCompanies}
                          </span>
                        </td>
                        <td className="muted">{formatDate(search.createdAt)}</td>
                        <td>
                          <div className="inline-actions">
                            {(search.status === "DRAFT" ||
                              search.status === "COMPLETED") && (
                              <button
                                type="button"
                                className="btn-icon btn"
                                title="Executar"
                                onClick={() =>
                                  actionMutation.mutate({ id: search.id, action: "run" })
                                }
                              >
                                <Play size={15} />
                              </button>
                            )}
                            {(search.status === "QUEUED" ||
                              search.status === "RUNNING") && (
                              <button
                                type="button"
                                className="btn-icon btn"
                                title="Cancelar"
                                onClick={() =>
                                  actionMutation.mutate({
                                    id: search.id,
                                    action: "cancel"
                                  })
                                }
                              >
                                <XCircle size={15} />
                              </button>
                            )}
                            {(search.status === "FAILED" ||
                              search.status === "CANCELLED") && (
                              <button
                                type="button"
                                className="btn-icon btn"
                                title="Reprocessar"
                                onClick={() =>
                                  actionMutation.mutate({
                                    id: search.id,
                                    action: "retry"
                                  })
                                }
                              >
                                <RotateCcw size={15} />
                              </button>
                            )}
                            {search.status !== "RUNNING" &&
                              search.status !== "QUEUED" && (
                                <button
                                  type="button"
                                  className="btn-icon btn"
                                  title="Excluir"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Excluir a pesquisa "${search.name}"?`
                                      )
                                    ) {
                                      actionMutation.mutate({
                                        id: search.id,
                                        action: "delete"
                                      });
                                    }
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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
