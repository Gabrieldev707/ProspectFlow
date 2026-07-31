import {
  ArrowUpRight,
  Building2,
  Eye,
  Globe2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Star
} from "lucide-react";
import { useDeferredValue } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  formatPhoneBR,
  mailtoHref,
  resolveWhatsappTarget,
  telHref,
  whatsappHref,
  type ListCompaniesQuery
} from "@prospectflow/shared";
import { CompanyFilters, type CompanyFilterValues } from "../components/CompanyFilters.js";
import { Pagination } from "../components/Pagination.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { useCompanies } from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatDate } from "../lib/labels.js";

const DEFAULT_FILTERS: CompanyFilterValues = {
  search: "", category: "", subCategory: "", city: "", district: "", state: "",
  hasPhone: "", hasWhatsapp: "", hasWebsite: "", hasInstagram: "",
  minRating: "", minReviews: "", source: "", dataSource: "",
  businessStatus: "", analyzed: "", collectedFrom: "", collectedTo: "",
  sortBy: "createdAt", sortOrder: "desc"
};

function numberParam(value: string): number | undefined {
  return value ? Number(value) : undefined;
}

function booleanParam(value: string): boolean | undefined {
  return value === "true" ? true : value === "false" ? false : undefined;
}

function websiteHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}


export function CompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = Object.fromEntries(
    Object.entries(DEFAULT_FILTERS).map(([key, fallback]) => [
      key,
      searchParams.get(key) ?? fallback
    ])
  ) as unknown as CompanyFilterValues;
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const deferredSearch = useDeferredValue(filters.search);
  const queryParams: Partial<ListCompaniesQuery> = {
    page,
    perPage: 20,
    search: deferredSearch || undefined,
    category: filters.category || undefined,
    subCategory: filters.subCategory || undefined,
    city: filters.city || undefined,
    district: filters.district || undefined,
    state: filters.state || undefined,
    hasPhone: booleanParam(filters.hasPhone),
    hasWhatsapp: booleanParam(filters.hasWhatsapp),
    hasWebsite: booleanParam(filters.hasWebsite),
    hasInstagram: booleanParam(filters.hasInstagram),
    minRating: numberParam(filters.minRating),
    minReviews: numberParam(filters.minReviews),
    source: filters.source || undefined,
    dataSource: filters.dataSource as ListCompaniesQuery["dataSource"] || undefined,
    businessStatus: filters.businessStatus as ListCompaniesQuery["businessStatus"] || undefined,
    analyzed: booleanParam(filters.analyzed),
    collectedFrom: filters.collectedFrom ? new Date(filters.collectedFrom) : undefined,
    collectedTo: filters.collectedTo ? new Date(`${filters.collectedTo}T23:59:59`) : undefined,
    sortBy: filters.sortBy as ListCompaniesQuery["sortBy"],
    sortOrder: filters.sortOrder as ListCompaniesQuery["sortOrder"]
  };
  const companiesQuery = useCompanies(queryParams);

  const setFilter = <K extends keyof CompanyFilterValues>(
    key: K,
    value: CompanyFilterValues[K]
  ) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === DEFAULT_FILTERS[key]) next.delete(key);
    else next.set(key, value);
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete("page");
    else next.set("page", String(nextPage));
    setSearchParams(next);
  };

  const clearFilters = () => setSearchParams({});

  const data = companiesQuery.data;
  const pageCompanies = data?.items ?? [];
  const visibleCount = pageCompanies.length;
  const withWebsite = pageCompanies.filter((company) => company.websiteUrl).length;
  const withContact = pageCompanies.filter(
    (company) => company.phone || company.whatsapp || company.email
  ).length;
  const withoutWebsite = visibleCount - withWebsite;
  const contactRate = visibleCount ? Math.round((withContact / visibleCount) * 100) : null;
  const opportunityRate = visibleCount
    ? Math.round((withoutWebsite / visibleCount) * 100)
    : null;
  const filtersActive = [...searchParams.keys()].some((key) => key !== "page");

  return (
    <main className="page companies-page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Base de prospecção</span>
          <h1>Empresas</h1>
          <p>Consulte os negócios coletados e identifique os melhores sinais comerciais.</p>
        </div>
        <Link className="btn btn-primary" to="/app/searches/new">
          <Search size={16} /> Buscar empresas
        </Link>
      </div>

      <section className="company-kpi-grid" aria-label="Resumo das empresas">
        <article className="company-kpi-card company-kpi-card-primary">
          <span className="company-kpi-icon company-kpi-icon-blue" aria-hidden="true">
            <Building2 size={19} />
          </span>
          <div className="company-kpi-content">
            <span>Empresas na base</span>
            <strong>{data ? data.total.toLocaleString("pt-BR") : "—"}</strong>
            <small>
              {filtersActive ? "considerando os filtros atuais" : "total de negócios coletados"}
            </small>
          </div>
        </article>
        <article className="company-kpi-card">
          <span className="company-kpi-icon company-kpi-icon-neutral" aria-hidden="true">
            <Eye size={19} />
          </span>
          <div className="company-kpi-content">
            <span>Exibidas agora</span>
            <strong>{data ? visibleCount : "—"}</strong>
            <small>
              {data
                ? `página ${data.page} de ${Math.max(data.totalPages, 1)}`
                : "carregando resultados"}
            </small>
          </div>
        </article>
        <article className="company-kpi-card">
          <span className="company-kpi-icon company-kpi-icon-green" aria-hidden="true">
            <Phone size={19} />
          </span>
          <div className="company-kpi-content">
            <span>Com contato</span>
            <strong>{data ? withContact : "—"}</strong>
            <small>
              {contactRate === null ? "carregando cobertura" : `${contactRate}% dos registros visíveis`}
            </small>
          </div>
        </article>
        <article className="company-kpi-card">
          <span className="company-kpi-icon company-kpi-icon-violet" aria-hidden="true">
            <Globe2 size={19} />
          </span>
          <div className="company-kpi-content">
            <span>Oportunidades digitais</span>
            <strong>{data ? withoutWebsite : "—"}</strong>
            <small>
              {opportunityRate === null
                ? "carregando cobertura"
                : `${opportunityRate}% estão sem site`}
            </small>
          </div>
        </article>
      </section>

      <CompanyFilters
        values={filters}
        active={filtersActive}
        onChange={setFilter}
        onClear={clearFilters}
      />

      <section className="card companies-card">
        <div className="card-header companies-card-header">
          <div className="companies-results-heading">
            <span className="companies-results-icon" aria-hidden="true">
              <Building2 size={18} />
            </span>
            <div>
              <h2>Base de empresas</h2>
              <p>
                {data
                  ? `${data.total.toLocaleString("pt-BR")} resultados encontrados`
                  : "Atualizando resultados..."}
              </p>
            </div>
          </div>
          <div className="companies-results-meta">
            {companiesQuery.isFetching && !companiesQuery.isLoading ? (
              <span className="sync-label">
                <span className="spinner spinner-sm" /> Atualizando
              </span>
            ) : null}
            {data ? <span className="results-page-pill">{visibleCount} nesta página</span> : null}
          </div>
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
            description={
              filtersActive
                ? "Ajuste ou limpe os filtros para ampliar a busca."
                : "Execute uma pesquisa para coletar empresas."
            }
            action={
              filtersActive ? (
                <button type="button" className="btn btn-sm" onClick={clearFilters}>
                  Limpar filtros
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-wrap companies-table-wrap">
              <table className="table companies-table">
                <colgroup>
                  <col className="companies-col-company" />
                  <col className="companies-col-location" />
                  <col className="companies-col-contact" />
                  <col className="companies-col-signals" />
                  <col className="companies-col-analysis" />
                  <col className="companies-col-action" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Localização</th>
                    <th>Contatos</th>
                    <th>Sinais comerciais</th>
                    <th>Última análise</th>
                    <th><span className="sr-only">Abrir</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((company) => {
                  const whatsapp = resolveWhatsappTarget(company);
                  const phoneUrl = telHref(company.phone);
                  const emailUrl = mailtoHref(company.email);
                  return (
                    <tr key={company.id}>
                      <td>
                        <div className="company-cell">
                          <div className="company-avatar company-avatar-lg" aria-hidden="true">
                            {company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}
                          </div>
                          <div>
                            <Link
                              className="row-link company-name"
                              to={`/app/companies/${company.id}`}
                            >
                              {company.name}
                            </Link>
                            <span>{company.category ?? "Segmento não informado"}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="table-detail">
                          <MapPin size={15} aria-hidden="true" />
                          <div>
                            <strong>{company.city ?? "Cidade não informada"}</strong>
                            <span>
                              {company.district ?? "Bairro não informado"}
                              {company.state ? ` · ${company.state}` : ""}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="contact-stack">
                          {phoneUrl ? (
                            <a href={phoneUrl}>
                              <Phone size={14} aria-hidden="true" />
                              <span>{formatPhoneBR(company.phone)}</span>
                            </a>
                          ) : null}
                          {whatsapp ? (
                            <a
                              href={whatsappHref(whatsapp.number)!}
                              target="_blank"
                              rel="noreferrer"
                              title={
                                whatsapp.confirmed
                                  ? "WhatsApp confirmado"
                                  : "Celular — WhatsApp não confirmado"
                              }
                            >
                              <MessageCircle size={14} aria-hidden="true" />
                              <span>
                                {formatPhoneBR(whatsapp.number)}
                                {whatsapp.confirmed ? "" : " ?"}
                              </span>
                            </a>
                          ) : null}
                          {emailUrl ? (
                            <a href={emailUrl}>
                              <Mail size={14} aria-hidden="true" />
                              <span>{company.email}</span>
                            </a>
                          ) : null}
                          {!phoneUrl && !emailUrl && !whatsapp ? (
                            <span className="company-contact-empty">Sem contato disponível</span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <div className="company-signal-stack">
                          <div className="company-reputation">
                            <span className="rating-pill">
                              <Star size={13} fill="currentColor" aria-hidden="true" />
                              {company.rating?.toFixed(1) ?? "—"}
                            </span>
                            <span>
                              {company.reviewsCount?.toLocaleString("pt-BR") ?? 0} avaliações
                            </span>
                          </div>
                          {company.websiteUrl ? (
                            <a
                              className="website-link"
                              href={company.websiteUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Globe2 size={14} aria-hidden="true" />
                              <span>{websiteHost(company.websiteUrl)}</span>
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          ) : (
                            <span className="opportunity-chip">Sem site · oportunidade</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div
                          className={`company-analysis-status ${company.lastAnalyzedAt ? "is-complete" : "is-pending"}`}
                        >
                          <span className="company-analysis-dot" aria-hidden="true" />
                          <div>
                            <strong>{company.lastAnalyzedAt ? "Analisada" : "Pendente"}</strong>
                            <span>
                              {company.lastAnalyzedAt
                                ? formatDate(company.lastAnalyzedAt)
                                : "Aguardando análise"}
                            </span>
                          </div>
                        </div>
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
      </section>
    </main>
  );
}
