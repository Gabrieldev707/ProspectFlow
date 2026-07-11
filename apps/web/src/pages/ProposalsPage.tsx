import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ProposalStatus,
  type PaginatedDTO,
  type ProposalListItemDTO
} from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import {
  PROPOSAL_STATUS_BADGE,
  PROPOSAL_STATUS_LABELS,
  SERVICE_LABELS,
  formatCurrency,
  formatDate
} from "../lib/labels.js";

function isExpired(proposal: ProposalListItemDTO): boolean {
  return (
    proposal.validUntil !== null &&
    new Date(proposal.validUntil) < new Date() &&
    (proposal.status === "SENT" ||
      proposal.status === "VIEWED" ||
      proposal.status === "NEGOTIATING" ||
      proposal.status === "READY")
  );
}

export function ProposalsPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>("");

  const proposalsQuery = useQuery({
    queryKey: ["proposals", page, status],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<ProposalListItemDTO>>("/proposals", {
          params: { page, perPage: 20, status: status || undefined }
        })
      ).data
  });

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Propostas</h1>
          <p>Orçamentos e propostas comerciais geradas a partir das oportunidades.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate("/app/proposals/new")}
        >
          <Plus size={15} />
          Nova proposta
        </button>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Todas as propostas</h2>
          <select
            className="input"
            style={{ width: 200 }}
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            <option value="">Todos os status</option>
            {Object.values(ProposalStatus).map((value) => (
              <option key={value} value={value}>
                {PROPOSAL_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        {proposalsQuery.isLoading ? (
          <LoadingState />
        ) : proposalsQuery.isError ? (
          <ErrorState
            message={apiErrorMessage(proposalsQuery.error)}
            onRetry={() => void proposalsQuery.refetch()}
          />
        ) : !proposalsQuery.data || proposalsQuery.data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma proposta ainda"
            description="Crie uma proposta a partir de uma oportunidade ou empresa."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Número</th>
                    <th>Empresa</th>
                    <th>Serviço</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th>Validade</th>
                    <th>Criada em</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {proposalsQuery.data.items.map((proposal) => (
                    <tr key={proposal.id}>
                      <td>
                        <Link className="row-link" to={`/app/proposals/${proposal.id}`}>
                          {proposal.number}
                        </Link>
                        <div className="muted small">{proposal.title}</div>
                      </td>
                      <td>
                        <Link
                          className="row-link"
                          to={`/app/companies/${proposal.companyId}`}
                        >
                          {proposal.companyName}
                        </Link>
                      </td>
                      <td>{SERVICE_LABELS[proposal.selectedService]}</td>
                      <td>{formatCurrency(proposal.total)}</td>
                      <td>
                        <span
                          className={`badge ${PROPOSAL_STATUS_BADGE[proposal.status]}`}
                        >
                          {PROPOSAL_STATUS_LABELS[proposal.status]}
                        </span>
                        {isExpired(proposal) ? (
                          <div className="muted small">Validade vencida</div>
                        ) : null}
                      </td>
                      <td>{formatDate(proposal.validUntil)}</td>
                      <td className="muted">{formatDate(proposal.createdAt)}</td>
                      <td>
                        <Link className="btn btn-sm" to={`/app/proposals/${proposal.id}`}>
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={proposalsQuery.data.page}
              totalPages={proposalsQuery.data.totalPages}
              total={proposalsQuery.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </main>
  );
}
