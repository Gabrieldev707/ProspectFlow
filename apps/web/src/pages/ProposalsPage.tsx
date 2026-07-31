import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ProposalStatus,
  type PaginatedDTO,
  type ProposalListItemDTO
} from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { FilterPanel } from "../components/FilterPanel.js";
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
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());

  const proposalsQuery = useQuery({
    queryKey: ["proposals", page, status, deferredSearch],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<ProposalListItemDTO>>("/proposals", {
          params: {
            page,
            perPage: 20,
            status: status || undefined,
            search: deferredSearch || undefined
          }
        })
      ).data
  });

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
          <span className="eyebrow">Documentos comerciais</span>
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

      <FilterPanel
        compact
        title="Localizar propostas"
        description="Busque pelo número, título ou empresa e refine pelo estado comercial."
        activeCount={Number(Boolean(search)) + Number(Boolean(status))}
        resultLabel={proposalsQuery.data ? `${proposalsQuery.data.total} encontradas` : undefined}
        onClear={clearFilters}
        primary={
          <>
            <div className="field system-filter-search">
              <label htmlFor="proposal-search">Buscar proposta</label>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="proposal-search"
                  className="input"
                  type="search"
                  placeholder="Número, título ou empresa"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="proposal-status">Status comercial</label>
              <select
                id="proposal-status"
                className="select"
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
          </>
        }
      />

      <div className="card">
        <div className="card-header">
          <div>
            <h2>Todas as propostas</h2>
            <p className="muted small">
              {proposalsQuery.data
                ? `${proposalsQuery.data.items.length} exibidas nesta página`
                : "Atualizando documentos..."}
            </p>
          </div>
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
            title={filtersActive ? "Nenhuma proposta com esses filtros" : "Nenhuma proposta ainda"}
            description={filtersActive ? "Ajuste os critérios para encontrar outros documentos." : "Crie uma proposta a partir de uma oportunidade ou empresa."}
            action={filtersActive ? <button type="button" className="btn btn-sm" onClick={clearFilters}>Limpar filtros</button> : undefined}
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
