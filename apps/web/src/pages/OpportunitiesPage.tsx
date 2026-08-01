import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Flame, Globe2, Mail, MapPin, Phone, Search, Sparkles, Star, Target } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { ListOpportunitiesQuery, OpportunityDTO } from "@prospectflow/shared";
import { ConfidenceBadge } from "../components/ConfidenceBadge.js";
import { OpportunityFilters, type OpportunityFilterValues } from "../components/OpportunityFilters.js";
import { Pagination } from "../components/Pagination.js";
import { PriorityBadge, ScoreBadge, ServiceBadge } from "../components/badges.js";
import { StatusTransitionDialog } from "../components/StatusTransitionDialog.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { queryKeys } from "../hooks/query-keys.js";
import { useOpportunities } from "../hooks/use-crm-intelligence.js";
import { useAnalyzeOpportunity } from "../hooks/use-hermes.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatOpportunityLocation, getPrimaryRecommendationReason } from "../lib/crm-presentation.js";
import { formatCurrencyRange, OPPORTUNITY_STATUS_LABELS } from "../lib/labels.js";
import { toggleOpportunityFavorite } from "../services/crm-intelligence-api.js";

const DEFAULT_FILTERS: OpportunityFilterValues = {
  search: "", category: "", city: "", district: "", state: "",
  minScore: "", maxScore: "", priority: "", confidence: "",
  recommendedService: "", status: "", hasWebsite: "", websiteHealth: "",
  hasPhone: "", hasWhatsapp: "", hasInstagram: "", hasEmail: "", favorite: "",
  minReviews: "", lastActivityFrom: "", lastActivityTo: "",
  noContactDays: "", sortBy: "score", sortOrder: "desc"
};

function numberParam(value: string): number | undefined {
  return value ? Number(value) : undefined;
}

function booleanParam(value: string): boolean | undefined {
  return value === "true" ? true : value === "false" ? false : undefined;
}

export function OpportunitiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedOpportunity, setSelectedOpportunity] = useState<OpportunityDTO | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [hermesNotice, setHermesNotice] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const filters = Object.fromEntries(
    Object.entries(DEFAULT_FILTERS).map(([key, fallback]) => [key, searchParams.get(key) ?? fallback])
  ) as unknown as OpportunityFilterValues;
  const page = Math.max(1, Number(searchParams.get("page") ?? 1) || 1);
  const searchId = searchParams.get("searchId") ?? "";
  const deferredSearch = useDeferredValue(filters.search);

  const queryParams: Partial<ListOpportunitiesQuery> = {
    page,
    perPage: 20,
    search: deferredSearch || undefined,
    category: filters.category || undefined,
    city: filters.city || undefined,
    district: filters.district || undefined,
    state: filters.state || undefined,
    minScore: numberParam(filters.minScore),
    maxScore: numberParam(filters.maxScore),
    priority: filters.priority as ListOpportunitiesQuery["priority"] || undefined,
    confidence: filters.confidence as ListOpportunitiesQuery["confidence"] || undefined,
    recommendedService: filters.recommendedService as ListOpportunitiesQuery["recommendedService"] || undefined,
    status: filters.status as ListOpportunitiesQuery["status"] || undefined,
    hasWebsite: booleanParam(filters.hasWebsite),
    weakWebsite: filters.websiteHealth === "weak" ? true : undefined,
    websiteDown: filters.websiteHealth === "down" ? true : undefined,
    hasPhone: booleanParam(filters.hasPhone),
    hasWhatsapp: booleanParam(filters.hasWhatsapp),
    hasInstagram: booleanParam(filters.hasInstagram),
    hasEmail: booleanParam(filters.hasEmail),
    favorite: booleanParam(filters.favorite),
    minReviews: numberParam(filters.minReviews),
    lastActivityFrom: filters.lastActivityFrom ? new Date(filters.lastActivityFrom) : undefined,
    lastActivityTo: filters.lastActivityTo ? new Date(`${filters.lastActivityTo}T23:59:59`) : undefined,
    noContactDays: numberParam(filters.noContactDays),
    searchId: searchId || undefined,
    sortBy: filters.sortBy as ListOpportunitiesQuery["sortBy"],
    sortOrder: filters.sortOrder as ListOpportunitiesQuery["sortOrder"]
  };
  const opportunitiesQuery = useOpportunities(queryParams);
  const analyzeWithHermes = useAnalyzeOpportunity();

  const favoriteMutation = useMutation({
    mutationFn: toggleOpportunityFavorite,
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const setFilter = <K extends keyof OpportunityFilterValues>(key: K, value: OpportunityFilterValues[K]) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === DEFAULT_FILTERS[key]) next.delete(key);
    else next.set(key, value);
    next.delete("page");
    setSearchParams(next, { replace: true });
  };
  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete("page"); else next.set("page", String(nextPage));
    setSearchParams(next);
  };
  const clearFilters = () => setSearchParams({});

  const data = opportunitiesQuery.data;
  const pageItems = data?.items ?? [];
  const hotCount = pageItems.filter((item) => item.score >= 75).length;
  // Ausência de site precisa ser VERIFICADA para virar argumento de venda.
  // `!websiteUrl` também é verdade para quem ninguém pesquisou (UNKNOWN), e
  // contar os dois juntos leva o operador a abordar dizendo "vi que vocês não
  // têm site" para uma empresa que tem.
  const noWebsiteCount = pageItems.filter(
    (item) => item.company.websiteStatus === "NOT_FOUND_AFTER_SEARCH"
  ).length;
  const favoriteCount = pageItems.filter((item) => item.favorite).length;
  const filtersActive = searchParams.size > 0;

  return (
    <main className="page opportunities-page">
      <div className="page-header page-header-featured">
        <div><span className="eyebrow">Inteligência comercial</span><h1>Oportunidades</h1><p>Priorize empresas com maior chance de contratar seus serviços.</p></div>
        <div className="inline-actions"><Link className="btn" to="/app/approvals"><Bot size={16} /> Contatos Hermes</Link><Link className="btn btn-primary" to="/app/searches/new"><Search size={16} /> Buscar novas empresas</Link></div>
      </div>

      <section className="metric-strip" aria-label="Resumo das oportunidades">
        <div className="metric-strip-item"><span className="metric-icon metric-icon-blue"><Target size={17} /></span><div><strong>{data?.total ?? "—"}</strong><span>Oportunidades encontradas</span></div></div>
        <div className="metric-strip-item"><span className="metric-icon metric-icon-violet"><Flame size={17} /></span><div><strong>{hotCount}</strong><span>Score alto nesta página</span></div></div>
        <div className="metric-strip-item"><span className="metric-icon metric-icon-yellow"><Sparkles size={17} /></span><div><strong>{noWebsiteCount}</strong><span>Sem site nesta página</span></div></div>
        <div className="metric-strip-item"><span className="metric-icon metric-icon-green"><Star size={17} /></span><div><strong>{favoriteCount}</strong><span>Favoritas nesta página</span></div></div>
      </section>

      {searchId ? <div className="context-banner"><Target size={16} /><span>Exibindo oportunidades de uma pesquisa específica.</span><button type="button" onClick={() => { const next = new URLSearchParams(searchParams); next.delete("searchId"); setSearchParams(next); }}>Ver todas</button></div> : null}
      {actionError ? <div className="alert-error" role="alert">{actionError}</div> : null}
      {hermesNotice ? <div className="context-banner"><Bot size={16} /><span>{hermesNotice}</span><Link to="/app/approvals">Revisar no Hermes</Link></div> : null}

      <OpportunityFilters values={filters} active={filtersActive} onChange={setFilter} onClear={clearFilters} />

      <section className="card opportunities-card">
        <div className="card-header companies-card-header"><div><h2>Lista priorizada</h2><p className="muted small">{data ? `${data.total.toLocaleString("pt-BR")} resultados` : "Atualizando oportunidades..."}</p></div>{opportunitiesQuery.isFetching && !opportunitiesQuery.isLoading ? <span className="sync-label"><span className="spinner spinner-sm" /> Atualizando</span> : null}</div>
        {opportunitiesQuery.isLoading ? <LoadingState /> : opportunitiesQuery.isError ? <ErrorState message={apiErrorMessage(opportunitiesQuery.error)} onRetry={() => void opportunitiesQuery.refetch()} /> : !data || data.items.length === 0 ? <EmptyState title="Nenhuma oportunidade encontrada" description={filtersActive ? "Ajuste os filtros para ampliar os resultados." : "Execute uma pesquisa para encontrar novas oportunidades."} action={filtersActive ? <button type="button" className="btn btn-sm" onClick={clearFilters}>Limpar filtros</button> : <Link className="btn btn-primary btn-sm" to="/app/searches/new">Nova pesquisa</Link>} /> : (
          <><div className="table-wrap"><table className="table opportunities-table"><thead><tr><th><span className="sr-only">Favorita</span></th><th>Empresa</th><th>Potencial</th><th>Recomendação</th><th>Contato e presença</th><th>Etapa</th><th><span className="sr-only">Abrir</span></th></tr></thead><tbody>{data.items.map((opportunity) => {
            const isFavoriting = favoriteMutation.isPending && favoriteMutation.variables === opportunity.id;
            return <tr key={opportunity.id}>
              <td><button type="button" className={opportunity.favorite ? "favorite-button active" : "favorite-button"} aria-label={opportunity.favorite ? `Remover ${opportunity.company.name} dos favoritos` : `Favoritar ${opportunity.company.name}`} disabled={isFavoriting} onClick={() => favoriteMutation.mutate(opportunity.id)}><Star size={16} fill={opportunity.favorite ? "currentColor" : "none"} /></button></td>
              <td><div className="opportunity-company-cell"><div className="company-avatar company-avatar-lg" aria-hidden="true">{opportunity.company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}</div><div><Link className="row-link opportunity-company-name" to={`/app/companies/${opportunity.companyId}`}>{opportunity.company.name}</Link><span>{opportunity.company.category ?? "Segmento não informado"}</span><small title={formatOpportunityLocation(opportunity)}><MapPin size={12} /> {opportunity.company.district ?? "Bairro não informado"} · {opportunity.company.city ?? "Cidade não informada"}</small></div></div></td>
              <td><div className="potential-cell"><ScoreBadge score={opportunity.score} /><PriorityBadge priority={opportunity.priority} /><ConfidenceBadge confidence={opportunity.scoreConfidence} label="" /></div></td>
              <td><div className="recommendation-cell"><ServiceBadge service={opportunity.recommendedService} /><span>{formatCurrencyRange(opportunity.estimatedTicketMin, opportunity.estimatedTicketMax)}</span><small title={getPrimaryRecommendationReason(opportunity)}>{getPrimaryRecommendationReason(opportunity)}</small></div></td>
              <td><div className="presence-cell"><span className={opportunity.company.websiteUrl ? "presence-item ok" : "presence-item opportunity"}><Globe2 size={14} /> {opportunity.company.websiteUrl ? "Com site" : "Sem site"}</span>{opportunity.company.phone ? <a href={`tel:${opportunity.company.phone}`}><Phone size={13} /> {opportunity.company.phone}</a> : null}{opportunity.company.email ? <a href={`mailto:${opportunity.company.email}`}><Mail size={13} /> {opportunity.company.email}</a> : null}</div></td>
              <td><button type="button" className="btn btn-sm" onClick={() => setSelectedOpportunity(opportunity)}>{OPPORTUNITY_STATUS_LABELS[opportunity.status]}</button></td>
              <td><div className="inline-actions"><button type="button" className="table-open-button" title="Analisar com Hermes" aria-label={`Analisar ${opportunity.company.name} com Hermes`} disabled={analyzeWithHermes.isPending && analyzeWithHermes.variables === opportunity.id} onClick={() => analyzeWithHermes.mutate(opportunity.id, { onSuccess: () => { setActionError(null); setHermesNotice(`Abordagem para ${opportunity.company.name} aguardando sua aprovação.`); }, onError: (error) => setActionError(apiErrorMessage(error)) })}>{analyzeWithHermes.isPending && analyzeWithHermes.variables === opportunity.id ? <span className="spinner spinner-sm" /> : <Bot size={16} />}</button><Link className="table-open-button" to={`/app/companies/${opportunity.companyId}`} aria-label={`Abrir detalhes de ${opportunity.company.name}`}><ArrowUpRight size={16} /></Link></div></td>
            </tr>;
          })}</tbody></table></div><Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} /></>
        )}
      </section>
      <StatusTransitionDialog open={selectedOpportunity !== null} opportunity={selectedOpportunity} onClose={() => setSelectedOpportunity(null)} />
    </main>
  );
}
