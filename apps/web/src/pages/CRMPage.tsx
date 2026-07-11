import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  OpportunityStatus,
  type CRMBoardColumnDTO
} from "@prospectflow/shared";
import { ScoreBadge, ServiceBadge } from "../components/badges.js";
import { ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { OPPORTUNITY_STATUS_LABELS } from "../lib/labels.js";

export function CRMPage() {
  const queryClient = useQueryClient();

  const boardQuery = useQuery({
    queryKey: ["crm-board"],
    queryFn: async () => (await api.get<CRMBoardColumnDTO[]>("/crm/board")).data
  });

  const moveMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OpportunityStatus }) =>
      (await api.patch(`/opportunities/${id}`, { status })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["crm-board"] });
    }
  });

  if (boardQuery.isLoading) {
    return (
      <main className="page">
        <LoadingState label="Carregando funil..." />
      </main>
    );
  }

  if (boardQuery.isError) {
    return (
      <main className="page">
        <ErrorState
          message={apiErrorMessage(boardQuery.error)}
          onRetry={() => void boardQuery.refetch()}
        />
      </main>
    );
  }

  const columns = boardQuery.data ?? [];

  return (
    <main className="page" style={{ maxWidth: "none" }}>
      <div className="page-header">
        <div>
          <h1>CRM</h1>
          <p>Acompanhe cada oportunidade pelo funil de prospecção.</p>
        </div>
      </div>

      <div className="kanban">
        {columns.map((column) => (
          <div key={column.status} className="kanban-col">
            <div className="kanban-col-header">
              <span>{OPPORTUNITY_STATUS_LABELS[column.status]}</span>
              <span className="count">{column.total}</span>
            </div>
            {column.opportunities.length === 0 ? (
              <p className="muted small" style={{ padding: "8px 6px" }}>
                Vazio
              </p>
            ) : (
              column.opportunities.map((opportunity) => (
                <div key={opportunity.id} className="kanban-card">
                  <Link
                    className="kanban-card-title row-link"
                    to={`/app/companies/${opportunity.companyId}`}
                  >
                    {opportunity.company.name}
                  </Link>
                  <div className="kanban-card-meta">
                    <ScoreBadge score={opportunity.score} />
                    <ServiceBadge service={opportunity.recommendedService} />
                  </div>
                  <select
                    className="select"
                    value={opportunity.status}
                    onChange={(event) =>
                      moveMutation.mutate({
                        id: opportunity.id,
                        status: event.target.value as OpportunityStatus
                      })
                    }
                  >
                    {Object.values(OpportunityStatus).map((status) => (
                      <option key={status} value={status}>
                        {OPPORTUNITY_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
