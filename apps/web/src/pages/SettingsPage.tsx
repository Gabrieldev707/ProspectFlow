import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import {
  RESPONSIBLE_USE_NOTICE,
  type CreditTransactionDTO,
  type PaginatedDTO
} from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, LoadingState } from "../components/states.js";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/labels.js";
import { useAuth } from "../lib/auth.js";

const TX_LABELS: Record<string, string> = {
  CREDIT: "Crédito",
  DEBIT: "Consumo",
  REFUND: "Estorno"
};

export function SettingsPage() {
  const { user, organization } = useAuth();
  const [page, setPage] = useState(1);

  const transactionsQuery = useQuery({
    queryKey: ["credit-transactions", page],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CreditTransactionDTO>>("/credits/transactions", {
          params: { page, perPage: 15 }
        })
      ).data
  });

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Configurações</h1>
          <p>Sua conta, organização e consumo de créditos.</p>
        </div>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-header">
            <h2>Perfil</h2>
          </div>
          <div className="card-body info-list">
            <div className="info-row">
              <span className="muted" style={{ width: 90 }}>
                Nome
              </span>
              <span>{user?.name}</span>
            </div>
            <div className="info-row">
              <span className="muted" style={{ width: 90 }}>
                Email
              </span>
              <span>{user?.email}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2>Organização</h2>
          </div>
          <div className="card-body info-list">
            <div className="info-row">
              <span className="muted" style={{ width: 90 }}>
                Nome
              </span>
              <span>{organization?.name}</span>
            </div>
            <div className="info-row">
              <span className="muted" style={{ width: 90 }}>
                Plano
              </span>
              <span className="badge badge-blue">{organization?.plan}</span>
            </div>
            <div className="info-row">
              <span className="muted" style={{ width: 90 }}>
                Créditos
              </span>
              <span>{organization?.credits.toLocaleString("pt-BR")}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="notice">
        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{RESPONSIBLE_USE_NOTICE}</span>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Extrato de créditos</h2>
        </div>
        {transactionsQuery.isLoading ? (
          <LoadingState />
        ) : !transactionsQuery.data || transactionsQuery.data.items.length === 0 ? (
          <EmptyState title="Nenhuma transação registrada" />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Tipo</th>
                    <th>Descrição</th>
                    <th>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {transactionsQuery.data.items.map((tx) => (
                    <tr key={tx.id}>
                      <td className="muted">{formatDateTime(tx.createdAt)}</td>
                      <td>
                        <span
                          className={`badge ${
                            tx.type === "DEBIT" ? "badge-red" : "badge-green"
                          }`}
                        >
                          {TX_LABELS[tx.type] ?? tx.type}
                        </span>
                      </td>
                      <td>{tx.description}</td>
                      <td>
                        {tx.type === "DEBIT" ? "-" : "+"}
                        {tx.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={transactionsQuery.data.page}
              totalPages={transactionsQuery.data.totalPages}
              total={transactionsQuery.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </main>
  );
}
