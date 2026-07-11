import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Building2,
  Globe2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Star
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { type CompanyDTO, type PaginatedDTO } from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";

function websiteHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function CompaniesPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [hasWebsite, setHasWebsite] = useState("");
  const deferredSearch = useDeferredValue(search);

  const companiesQuery = useQuery({
    queryKey: ["companies", page, deferredSearch, hasWebsite],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
          params: {
            page,
            perPage: 20,
            search: deferredSearch || undefined,
            hasWebsite: hasWebsite || undefined
          }
        })
      ).data
  });

  const data = companiesQuery.data;
  const pageCompanies = data?.items ?? [];
  const withWebsite = pageCompanies.filter((company) => company.websiteUrl).length;
  const ratedCompanies = pageCompanies.filter((company) => company.rating !== null);
  const averageRating = ratedCompanies.length
    ? ratedCompanies.reduce((sum, company) => sum + (company.rating ?? 0), 0) /
      ratedCompanies.length
    : 0;
  const filtersActive = Boolean(search || hasWebsite);

  const clearFilters = () => {
    setSearch("");
    setHasWebsite("");
    setPage(1);
  };

  return (
    <main className="page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Base de prospecção</span>
          <h1>Empresas</h1>
          <p>Encontre contatos, sinais digitais e contexto para sua próxima abordagem.</p>
        </div>
        <Link className="btn btn-primary" to="/app/searches/new">
          <Plus size={16} />
          Nova pesquisa
        </Link>
      </div>

      <section className="companies-overview" aria-label="Resumo das empresas">
        <div className="overview-primary">
          <span className="metric-icon metric-icon-blue"><Building2 size={18} /></span>
          <div>
            <strong>{data?.total?.toLocaleString("pt-BR") ?? "—"}</strong>
            <span>empresas encontradas</span>
          </div>
        </div>
        <div className="overview-stat">
          <span>Com site nesta página</span>
          <strong>{withWebsite}</strong>
        </div>
        <div className="overview-stat">
          <span>Sem site nesta página</span>
          <strong>{pageCompanies.length - withWebsite}</strong>
        </div>
        <div className="overview-stat">
          <span>Avaliação média</span>
          <strong className="rating-value"><Star size={15} fill="currentColor" /> {averageRating ? averageRating.toFixed(1) : "—"}</strong>
        </div>
      </section>

      <section className="card filter-card" aria-label="Filtros de empresas">
        <div className="card-body">
          <div className="filter-bar filter-bar-enhanced">
            <div className="field grow">
              <label htmlFor="c-search">Buscar empresa</label>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  id="c-search"
                  type="search"
                  className="input"
                  placeholder="Nome, segmento ou cidade"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="field filter-select-field">
              <label htmlFor="c-website">Presença digital</label>
              <select
                id="c-website"
                className="select"
                value={hasWebsite}
                onChange={(event) => {
                  setHasWebsite(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos os perfis</option>
                <option value="false">Oportunidades sem site</option>
                <option value="true">Empresas com site</option>
              </select>
            </div>
            <button
              type="button"
              className="btn"
              onClick={clearFilters}
              disabled={!filtersActive}
            >
              <RotateCcw size={15} />
              Limpar
            </button>
          </div>
        </div>
      </section>

      <section className="card companies-card">
        <div className="card-header companies-card-header">
          <div>
            <h2>Empresas coletadas</h2>
            <p className="muted small">
              {data ? `${data.total.toLocaleString("pt-BR")} resultado${data.total === 1 ? "" : "s"}` : "Atualizando resultados..."}
            </p>
          </div>
          {companiesQuery.isFetching && !companiesQuery.isLoading ? (
            <span className="sync-label"><span className="spinner spinner-sm" /> Atualizando</span>
          ) : null}
        </div>

        {companiesQuery.isLoading ? (
          <LoadingState />
        ) : companiesQuery.isError ? (
          <ErrorState
            message={apiErrorMessage(companiesQuery.error)}
            onRetry={() => void companiesQuery.refetch()}
          />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            title={filtersActive ? "Nenhuma empresa com esses filtros" : "Nenhuma empresa encontrada"}
            description={filtersActive ? "Ajuste ou limpe os filtros para ampliar a busca." : "Execute uma pesquisa para coletar empresas."}
            action={filtersActive ? <button type="button" className="btn btn-sm" onClick={clearFilters}>Limpar filtros</button> : undefined}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table companies-table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Localização</th>
                    <th>Contato</th>
                    <th>Reputação</th>
                    <th>Presença digital</th>
                    <th><span className="sr-only">Abrir</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((company) => (
                    <tr key={company.id}>
                      <td>
                        <div className="company-cell">
                          <div className="company-avatar company-avatar-lg" aria-hidden="true">
                            {company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}
                          </div>
                          <div>
                            <Link className="row-link company-name" to={`/app/companies/${company.id}`}>
                              {company.name}
                            </Link>
                            <span>{company.category ?? "Segmento não informado"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="table-detail">
                          <MapPin size={15} />
                          <div>
                            <strong>{company.city ?? "Cidade não informada"}</strong>
                            <span>{[company.district, company.state].filter(Boolean).join(" · ") || "—"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="contact-stack">
                          {company.phone ? (
                            <a href={`tel:${company.phone}`}><Phone size={14} /> {company.phone}</a>
                          ) : null}
                          {company.email ? (
                            <a href={`mailto:${company.email}`}><Mail size={14} /> {company.email}</a>
                          ) : null}
                          {!company.phone && !company.email ? <span className="muted">Sem contato</span> : null}
                        </div>
                      </td>
                      <td>
                        <div className="reputation-cell">
                          <span className="rating-pill"><Star size={13} fill="currentColor" /> {company.rating?.toFixed(1) ?? "—"}</span>
                          <span>{company.reviewsCount?.toLocaleString("pt-BR") ?? 0} avaliações</span>
                        </div>
                      </td>
                      <td>
                        {company.websiteUrl ? (
                          <a
                            className="website-link"
                            href={company.websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Globe2 size={15} />
                            <span>{websiteHost(company.websiteUrl)}</span>
                            <ArrowUpRight size={13} />
                          </a>
                        ) : (
                          <span className="opportunity-chip">Sem site · oportunidade</span>
                        )}
                      </td>
                      <td>
                        <Link
                          className="table-open-button"
                          to={`/app/companies/${company.id}`}
                          aria-label={`Abrir detalhes de ${company.name}`}
                        >
                          <ArrowUpRight size={16} />
                        </Link>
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
      </section>
    </main>
  );
}
