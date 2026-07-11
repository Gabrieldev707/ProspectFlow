import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { type CompanyDTO, type PaginatedDTO } from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";

export function CompaniesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [hasWebsite, setHasWebsite] = useState("");

  const companiesQuery = useQuery({
    queryKey: ["companies", page, search, hasWebsite],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
          params: {
            page,
            perPage: 20,
            search: search || undefined,
            hasWebsite: hasWebsite || undefined
          }
        })
      ).data
  });

  const data = companiesQuery.data;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Empresas</h1>
          <p>Todas as empresas coletadas pelas suas pesquisas.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <div className="filter-bar">
            <div className="field grow">
              <label htmlFor="c-search">Buscar</label>
              <input
                id="c-search"
                className="input"
                placeholder="Nome da empresa"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="c-website">Possui site</label>
              <select
                id="c-website"
                className="select"
                value={hasWebsite}
                onChange={(event) => {
                  setHasWebsite(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Indiferente</option>
                <option value="false">Sem site</option>
                <option value="true">Com site</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        {companiesQuery.isLoading ? (
          <LoadingState />
        ) : companiesQuery.isError ? (
          <ErrorState
            message={apiErrorMessage(companiesQuery.error)}
            onRetry={() => void companiesQuery.refetch()}
          />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma empresa encontrada"
            description="Execute uma pesquisa para coletar empresas."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Segmento</th>
                    <th>Cidade</th>
                    <th>Telefone</th>
                    <th>Nota</th>
                    <th>Avaliações</th>
                    <th>Site</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((company) => (
                    <tr key={company.id}>
                      <td>
                        <Link className="row-link" to={`/app/companies/${company.id}`}>
                          {company.name}
                        </Link>
                      </td>
                      <td>{company.category ?? "—"}</td>
                      <td>{company.city ?? "—"}</td>
                      <td>{company.phone ?? "—"}</td>
                      <td>{company.rating?.toFixed(1) ?? "—"}</td>
                      <td>{company.reviewsCount ?? "—"}</td>
                      <td>
                        {company.websiteUrl ? (
                          <span className="badge badge-green">Sim</span>
                        ) : (
                          <span className="badge badge-red">Não</span>
                        )}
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
