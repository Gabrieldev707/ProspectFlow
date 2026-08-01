import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Globe,
  Map,
  MapPin,
  Phone,
  Radar,
  Search,
  Sparkles,
  Trash2
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { CompanyDTO, MarketOpportunityDTO, MarketRadarScanInput } from "@prospectflow/shared";
import { ConfidenceBadge } from "../components/ConfidenceBadge.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { RadarEvidenceDrawer } from "../components/RadarEvidenceDrawer.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import {
  useEnrichCompany,
  useClearRadarHistory,
  useRadarJobStatus,
  useRadarCompanies,
  useRadarResults,
  useStartRadarScan,
  type RadarDiscoverQuery
} from "../hooks/use-data-engine.js";
import { apiErrorMessage } from "../lib/api.js";
import { loadProspectingPreferences } from "../lib/settings.js";
import { websiteAbsence } from "../lib/website-absence.js";

const CATEGORY_SUGGESTIONS = [
  "Fisioterapia",
  "Clínicas",
  "Odontologia",
  "Estética",
  "Advocacia",
  "Contabilidade",
  "Restaurantes",
  "Academias",
  "Salão de Beleza",
  "Barbearias",
  "Pet Shop",
  "Imobiliárias",
  "Nutrição",
  "Psicologia",
  "Óticas",
  "Arquitetura"
];

function parseCategories(value: string): string[] {
  return [...new Set(value.split(",").map((category) => category.trim()).filter(Boolean))].slice(0, 20);
}

function scoreClass(opportunity: MarketOpportunityDTO): string {
  if (opportunity.confidenceLevel === "LOW") return "radar-score-unknown";
  if (opportunity.opportunityScore >= 70) return "radar-score-high";
  if (opportunity.opportunityScore >= 45) return "radar-score-medium";
  return "radar-score-low";
}

function winnerCategories(
  opportunities: MarketOpportunityDTO[],
  selectedIds: Set<string>
): string[] {
  const selected = opportunities.filter((item) => selectedIds.has(item.id));
  const qualified = opportunities.filter(
    (item) => item.confidenceLevel !== "LOW" && item.opportunityScore >= 45
  );
  return (selected.length > 0 ? selected : qualified.length > 0 ? qualified : opportunities)
    .slice(0, 5)
    .map((item) => item.category);
}

function categoryScore(
  category: string,
  opportunities: MarketOpportunityDTO[]
): MarketOpportunityDTO | undefined {
  return opportunities.find(
    (opportunity) => opportunity.category.toLocaleLowerCase("pt-BR") === category.toLocaleLowerCase("pt-BR")
  );
}

/**
 * Um lead só serve para abordagem se der para falar com ele. Website UNKNOWN
 * nunca vira "lacuna digital": ausência não confirmada não é prova de falha.
 */
type LeadTier = "GAP" | "VERIFIED" | "UNVERIFIED" | "NO_CONTACT";

function hasContact(company: CompanyDTO): boolean {
  return Boolean(company.phone || company.whatsapp || company.email || company.instagramUrl);
}

function leadTier(company: CompanyDTO): LeadTier {
  if (!hasContact(company)) return "NO_CONTACT";
  if (company.websiteStatus === "NOT_FOUND_AFTER_SEARCH") return "GAP";
  if (company.websiteStatus === "FOUND") return "VERIFIED";
  return "UNVERIFIED";
}

const WEBSITE_VERACITY: Record<string, { label: string; tone: string }> = {
  FOUND: { label: "Site verificado", tone: "is-verified" },
  INACCESSIBLE: { label: "Site fora do ar", tone: "is-broken" },
  JS_RENDER_REQUIRED: { label: "Site exige JS", tone: "is-broken" },
  UNKNOWN: { label: "Site não verificado", tone: "is-unknown" }
};

/**
 * NOT_FOUND_AFTER_SEARCH saiu do mapa acima porque não é UM estado: quando só
 * a busca verificou, a afirmação erra 45% das vezes; quando o Maps confirmou,
 * é sólida. Ver `lib/website-absence.ts`.
 */
const ABSENCE_TONE: Record<string, string> = {
  found: "is-verified",
  confirmed: "is-gap",
  weak: "is-unknown",
  unknown: "is-unknown"
};

type LeadFilter = "all" | "actionable" | "gap" | "verified";

const LEAD_FILTERS: { id: LeadFilter; label: string; hint: string }[] = [
  { id: "all", label: "Todas", hint: "Tudo que o worker trouxe" },
  { id: "actionable", label: "Abordáveis", hint: "Tem telefone, WhatsApp, e-mail ou Instagram" },
  { id: "gap", label: "Alvo: sem site", hint: "Contato + nenhum site achado. Confira o selo de cada linha: só \"conferido 2×\" aguenta o pitch." },
  { id: "verified", label: "Site verificado", hint: "Contato + site confirmado de verdade" }
];

function matchesLeadFilter(company: CompanyDTO, filter: LeadFilter): boolean {
  const tier = leadTier(company);
  if (filter === "all") return true;
  if (filter === "actionable") return tier !== "NO_CONTACT";
  if (filter === "gap") return tier === "GAP";
  return tier === "VERIFIED";
}

export function RadarPage() {
  const [preferences] = useState(loadProspectingPreferences);
  const [country, setCountry] = useState(preferences.country);
  const [state, setState] = useState(preferences.state);
  const [city, setCity] = useState(preferences.city);
  const [district, setDistrict] = useState("");
  const [radiusKm, setRadiusKm] = useState(preferences.radiusKm);
  const [categoryInput, setCategoryInput] = useState("Fisioterapia, Clínicas, Odontologia");
  const [sampleSize, setSampleSize] = useState(15);
  const [submittedInput, setSubmittedInput] = useState<MarketRadarScanInput | null>(null);
  const [radarQuery, setRadarQuery] = useState<RadarDiscoverQuery | null>(null);
  const [phase2Categories, setPhase2Categories] = useState<string[]>([]);
  const [phase2RunToken, setPhase2RunToken] = useState<string | null>(null);
  const [selectedOpportunityIds, setSelectedOpportunityIds] = useState<Set<string>>(new Set());
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<Set<string>>(new Set());
  const [selectedCompany, setSelectedCompany] = useState<CompanyDTO | null>(null);
  const [batchEnriching, setBatchEnriching] = useState(false);
  const [leadFilter, setLeadFilter] = useState<LeadFilter>("all");
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeScanPhase, setActiveScanPhase] = useState<1 | 2 | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => parseCategories(categoryInput), [categoryInput]);
  const startScan = useStartRadarScan();
  const clearRadarHistory = useClearRadarHistory();
  const enrichCompany = useEnrichCompany();
  const radarJobQuery = useRadarJobStatus(activeJobId);
  const radarJob = radarJobQuery.data;
  const scanFailed = radarJob?.status === "FAILED";
  const scanPending = Boolean(activeJobId) && (
    !radarJob || radarJob.status === "PENDING" || radarJob.status === "RUNNING"
  );
  const radarCompaniesQuery = useRadarCompanies(
    phase2RunToken,
    phase2Categories.length > 0 && Boolean(phase2RunToken)
  );
  const deepStatus = radarCompaniesQuery.data?.status;
  const deepProcessing = phase2Categories.length > 0 && !scanFailed && (
    radarCompaniesQuery.isLoading || deepStatus === undefined || deepStatus === "PENDING" || deepStatus === "RUNNING"
  );
  const radarResults = useRadarResults(
    radarQuery,
    radarQuery?.categories.length ?? 0,
    deepProcessing,
    scanFailed
  );
  const opportunities = radarResults.data ?? [];
  const isPhase1Processing = Boolean(radarQuery) && activeScanPhase === 1 && !scanFailed && (
    scanPending || opportunities.length < (radarQuery?.categories.length ?? 0)
  );
  const selectedWinners = winnerCategories(opportunities, selectedOpportunityIds);
  const radarCompanyItems = useMemo(
    () => radarCompaniesQuery.data?.items ?? [],
    [radarCompaniesQuery.data]
  );
  const leadCounts = useMemo(
    () => ({
      all: radarCompanyItems.length,
      actionable: radarCompanyItems.filter(({ company }) => matchesLeadFilter(company, "actionable")).length,
      gap: radarCompanyItems.filter(({ company }) => matchesLeadFilter(company, "gap")).length,
      verified: radarCompanyItems.filter(({ company }) => matchesLeadFilter(company, "verified")).length
    }),
    [radarCompanyItems]
  );
  const visibleCompanies = useMemo(
    () => radarCompanyItems.filter(({ company }) => matchesLeadFilter(company, leadFilter)),
    [radarCompanyItems, leadFilter]
  );
  const scanError = scanFailed
    ? radarJob.errorMessage ?? "O worker não conseguiu concluir esta varredura."
    : radarJobQuery.isError
      ? apiErrorMessage(radarJobQuery.error)
      : null;
  const deepError = deepStatus === "FAILED"
    ? "O enriquecimento profundo encontrou uma falha. Tente novamente ou limpe esta execução."
    : radarCompaniesQuery.isError
      ? apiErrorMessage(radarCompaniesQuery.error)
      : null;
  const visibleError = error ?? scanError ?? deepError;

  const closeEvidence = useCallback(() => setSelectedCompany(null), []);

  const buildInput = (targetCategories: string[], deepCount: number): MarketRadarScanInput => ({
    country: country.trim(),
    state: state.trim(),
    city: city.trim(),
    district: district.trim() || null,
    radiusKm,
    categories: targetCategories,
    sampleSize,
    deepEnrichmentTopCategories: deepCount
  });

  const validateFilters = (): string | null => {
    if (state.trim().length < 2) return "Informe o estado da varredura.";
    if (city.trim().length < 2) return "Informe a cidade ou região da varredura.";
    if (categories.length === 0) return "Informe ao menos um segmento.";
    if (categories.some((category) => category.length < 2)) return "Cada segmento deve ter ao menos 2 caracteres.";
    return null;
  };

  const handlePhase1 = async () => {
    const validationError = validateFilters();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setCleanupMessage(null);
    setActiveJobId(null);
    setActiveScanPhase(1);
    const input = buildInput(categories, 0);
    const calculatedFrom = new Date(Date.now() - 1_000);
    try {
      const scan = await startScan.mutateAsync(input);
      setActiveJobId(scan.jobId);
      setSubmittedInput(input);
      setRadarQuery({ city: input.city, categories: input.categories, calculatedFrom });
      setPhase2Categories([]);
      setPhase2RunToken(null);
      setSelectedOpportunityIds(new Set());
      setSelectedCompanyIds(new Set());
    } catch (scanError) {
      setError(apiErrorMessage(scanError));
    }
  };

  const handlePhase2 = async () => {
    if (!submittedInput || selectedWinners.length === 0) return;
    setError(null);
    setCleanupMessage(null);
    setActiveJobId(null);
    setActiveScanPhase(2);
    const input = { ...submittedInput, categories: selectedWinners, deepEnrichmentTopCategories: selectedWinners.length };
    const calculatedFrom = new Date(Date.now() - 1_000);
    try {
      const scan = await startScan.mutateAsync(input);
      setActiveJobId(scan.jobId);
      setPhase2RunToken(scan.runToken);
      setSubmittedInput(input);
      setPhase2Categories(selectedWinners);
      setRadarQuery({ city: input.city, categories: input.categories, calculatedFrom });
      setSelectedCompanyIds(new Set());
    } catch (scanError) {
      setError(apiErrorMessage(scanError));
    }
  };

  const handleClearHistory = async () => {
    setError(null);
    try {
      const result = await clearRadarHistory.mutateAsync();
      setSubmittedInput(null);
      setRadarQuery(null);
      setPhase2Categories([]);
      setPhase2RunToken(null);
      setSelectedOpportunityIds(new Set());
      setSelectedCompanyIds(new Set());
      setActiveJobId(null);
      setActiveScanPhase(null);
      setCleanupOpen(false);
      setCleanupMessage(
        `${result.deletedSearches} pesquisa(s), ${result.deletedMarketOpportunities} KPI(s) e ${result.deletedCompanies} empresa(s) de teste removidos.`
      );
    } catch (cleanupError) {
      setCleanupOpen(false);
      setError(apiErrorMessage(cleanupError));
    }
  };

  const handleSelectedEnrichment = async () => {
    if (selectedCompanyIds.size === 0) return;
    setBatchEnriching(true);
    setError(null);
    try {
      for (const companyId of selectedCompanyIds) {
        await enrichCompany.mutateAsync({ companyId });
      }
      setSelectedCompanyIds(new Set());
    } catch (enrichmentError) {
      setError(apiErrorMessage(enrichmentError));
    } finally {
      setBatchEnriching(false);
    }
  };

  const toggleOpportunity = (id: string) => {
    setSelectedOpportunityIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCompany = (id: string) => {
    setSelectedCompanyIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <main className="page page-wide radar-page">
      <header className="radar-hero">
        <div className="radar-hero-copy">
          <span className="radar-hero-icon"><Radar size={25} /></span>
          <div>
            <span className="eyebrow">Data Engine · Inteligência local</span>
            <h1>Radar de Oportunidades Locais</h1>
            <p>Compare segmentos com uma amostra leve e aprofunde somente onde os sinais comerciais forem mais fortes.</p>
          </div>
        </div>
        <div className="radar-phase-legend" aria-label="Etapas do radar">
          <span className="radar-phase-legend-title">Fluxo em 2 fases</span>
          <span className={radarQuery ? "is-complete" : "is-active"}><Search size={15} /> Fase 1 · Varredura leve</span>
          <ArrowRight size={16} className="radar-phase-arrow" />
          <span className={phase2Categories.length > 0 ? "is-active" : ""}><Sparkles size={15} /> Fase 2 · Enriquecimento</span>
        </div>
      </header>

      {visibleError ? <div className="alert-error radar-alert" role="alert"><AlertCircle size={18} /> {visibleError}</div> : null}
      {cleanupMessage ? <div className="alert-success radar-alert" role="status"><CheckCircle2 size={18} /> {cleanupMessage}</div> : null}

      <section className="card radar-filter-card" aria-labelledby="radar-filter-title">
        <div className="radar-filter-heading">
          <div>
            <span className="radar-step-number">1</span>
            <div><h2 id="radar-filter-title">Defina o mercado</h2><p>Separe segmentos por vírgula para compará-los na mesma região.</p></div>
          </div>
          <div className="radar-filter-actions">
            <span className="badge badge-blue">10–20 empresas por segmento</span>
            <button type="button" className="btn btn-sm btn-danger" disabled={scanPending || deepProcessing || clearRadarHistory.isPending} onClick={() => setCleanupOpen(true)}>
              <Trash2 size={14} /> Limpar Radar e dados de teste
            </button>
          </div>
        </div>
        <div className="radar-filter-grid">
          <div className="field"><label htmlFor="radar-country">País</label><input id="radar-country" className="input" value={country} onChange={(event) => setCountry(event.target.value)} /></div>
          {/* O placeholder dizia "São Paulo" nos DOIS campos, e o provider cortava
              os dois primeiros caracteres do estado: quem seguia a tela digitava
              "São Paulo" e virava "SÃ", uma sigla que não existe. Agora o campo
              aceita sigla ou nome, e pode ficar vazio — a cidade resolve o estado
              sozinha quando não houver município homônimo. */}
          <div className="field"><label htmlFor="radar-state">Estado <span className="field-hint">(opcional)</span></label><input id="radar-state" className="input" placeholder="PB ou Paraíba" value={state} onChange={(event) => setState(event.target.value)} /></div>
          <div className="field"><label htmlFor="radar-city">Cidade ou região</label><div className="input-with-icon"><MapPin size={16} /><input id="radar-city" className="input" placeholder="Campina Grande" value={city} onChange={(event) => setCity(event.target.value)} /></div></div>
          <div className="field"><label htmlFor="radar-district">Bairro <span className="optional-label">opcional</span></label><input id="radar-district" className="input" placeholder="Moema" value={district} onChange={(event) => setDistrict(event.target.value)} /></div>
          <div className="field radar-category-field">
            <label htmlFor="radar-categories">Segmentos ou categorias</label>
            <div className="input-with-icon"><Building2 size={16} /><input id="radar-categories" className="input" value={categoryInput} onChange={(event) => setCategoryInput(event.target.value)} /></div>
            <div className="radar-category-chips" aria-label="Sugestões de categorias">
              {CATEGORY_SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setCategoryInput((current) => parseCategories(`${current},${suggestion}`).join(", "))}>+ {suggestion}</button>
              ))}
            </div>
          </div>
          <div className="field"><label htmlFor="radar-radius">Raio</label><select id="radar-radius" className="select" value={radiusKm} onChange={(event) => setRadiusKm(Number(event.target.value))}><option value={5}>5 km</option><option value={10}>10 km</option><option value={20}>20 km</option><option value={30}>30 km</option></select></div>
          <div className="field"><label htmlFor="radar-sample">Amostra por segmento</label><select id="radar-sample" className="select" value={sampleSize} onChange={(event) => setSampleSize(Number(event.target.value))}><option value={10}>10 empresas</option><option value={15}>15 empresas</option><option value={20}>20 empresas</option></select></div>
          <button type="button" className="btn btn-primary btn-lg radar-scan-button" disabled={startScan.isPending} onClick={() => void handlePhase1()}>
            {startScan.isPending && phase2Categories.length === 0 ? <span className="spinner spinner-sm spinner-light" /> : <Search size={17} />}
            {startScan.isPending && phase2Categories.length === 0 ? "Acionando Radar..." : "Acionar Radar (Fase 1)"}
          </button>
        </div>
      </section>

      {activeJobId ? (
        <section className={`card radar-job-card ${scanFailed ? "is-failed" : radarJob?.status === "COMPLETED" ? "is-complete" : "is-running"}`} role="status" aria-live="polite">
          <div className="radar-job-icon">
            {scanFailed ? <AlertCircle size={20} /> : radarJob?.status === "COMPLETED" ? <CheckCircle2 size={20} /> : <Radar size={20} />}
          </div>
          <div className="radar-job-content">
            <div className="radar-job-heading">
              <div>
                <strong>{scanFailed ? "A varredura encontrou um erro" : radarJob?.status === "COMPLETED" ? `Fase ${activeScanPhase} concluída` : radarJob?.status === "PENDING" ? "Radar aguardando na fila" : "Radar analisando o mercado"}</strong>
                <span>{scanFailed ? "Você pode tentar novamente sem ficar preso em uma tela de carregamento." : radarJob?.status === "COMPLETED" ? "Os resultados já foram persistidos e estão sendo exibidos abaixo." : `${submittedInput?.categories.length ?? categories.length} segmento(s) · ${submittedInput?.city ?? city}`}</span>
              </div>
              <strong>{radarJob?.progress ?? 0}%</strong>
            </div>
            <div className="radar-job-progress" aria-label={`Progresso do Radar: ${radarJob?.progress ?? 0}%`}>
              <span style={{ width: `${radarJob?.progress ?? 0}%` }} />
            </div>
            <small>{radarJob?.status === "RUNNING" ? "Consultando empresas e calculando sinais por categoria." : radarJob?.status === "PENDING" ? "O worker iniciará automaticamente assim que a fila estiver livre." : scanFailed ? radarJob?.errorMessage ?? "Falha operacional registrada." : activeScanPhase === 2 ? "O enriquecimento profundo seguirá nas filas de empresas e websites." : "Comparação superficial pronta para análise."}</small>
          </div>
          {scanFailed ? (
            <button type="button" className="btn btn-sm" disabled={startScan.isPending} onClick={() => void (activeScanPhase === 2 ? handlePhase2() : handlePhase1())}>
              Tentar novamente
            </button>
          ) : null}
        </section>
      ) : null}

      {radarQuery ? (
        <section className="radar-results-section" aria-labelledby="radar-results-title">
          <div className="radar-section-heading">
            <div><span className="radar-step-number">2</span><div><h2 id="radar-results-title">Oportunidades por categoria</h2><p>O score considera cobertura de contato, lacuna digital confirmada e densidade do mercado.</p></div></div>
            {scanFailed && activeScanPhase === 1 ? <span className="badge badge-red"><AlertCircle size={13} /> Fase 1 interrompida</span> : isPhase1Processing ? <span className="radar-worker-status"><span className="spinner spinner-sm" /> Varredura em andamento via Worker...</span> : <span className="badge badge-green"><CheckCircle2 size={13} /> Fase 1 concluída</span>}
          </div>

          {scanFailed && activeScanPhase === 1 ? (
            <div className="card"><ErrorState message={scanError ?? "A varredura falhou."} onRetry={() => void handlePhase1()} /></div>
          ) : radarResults.isLoading && opportunities.length === 0 ? (
            <div className="card"><LoadingState label="Mapeando oportunidades locais..." /></div>
          ) : radarResults.isError ? (
            <div className="card"><ErrorState message={apiErrorMessage(radarResults.error)} onRetry={() => void radarResults.refetch()} /></div>
          ) : opportunities.length === 0 ? (
            <div className="card"><LoadingState label="Aguardando os primeiros resultados do worker..." /></div>
          ) : (
            <div className="radar-opportunity-grid">
              {opportunities.map((opportunity, index) => (
                <article key={opportunity.id} className={`radar-opportunity-card ${selectedOpportunityIds.has(opportunity.id) ? "is-selected" : ""}`}>
                  <div className="radar-opportunity-topline"><span className="radar-rank">#{index + 1}</span><label className="radar-select-control"><input type="checkbox" checked={selectedOpportunityIds.has(opportunity.id)} onChange={() => toggleOpportunity(opportunity.id)} /><span>Fase 2</span></label></div>
                  <div className="radar-opportunity-title"><span><Building2 size={18} /></span><div><h3>{opportunity.category}</h3><p>{opportunity.city} · amostra de {opportunity.sampleSize}</p></div></div>
                  <div className="radar-score-row"><div className={`radar-score-ring ${scoreClass(opportunity)}`}><strong>{opportunity.opportunityScore}</strong><span>/100</span></div><div><span>Oportunidade digital</span><ConfidenceBadge confidence={opportunity.confidenceLevel} /></div></div>
                  <div className="radar-signal-grid"><div><strong>{opportunity.companiesFound}</strong><span>empresas</span></div><div><strong>{Math.round(opportunity.contactCoverage * 100)}%</strong><span>com contato</span></div><div><strong>{Math.round(opportunity.confirmedDigitalGap * 100)}%</strong><span>lacuna confirmada</span></div></div>
                  <p className="radar-confidence-note">Confiança {opportunity.confidenceScore}/100 · {opportunity.websitesUnknown} websites ainda UNKNOWN</p>
                </article>
              ))}
            </div>
          )}

          {opportunities.length > 0 && !isPhase1Processing ? (
            <div className="radar-phase2-action">
              <div><span className="radar-phase2-icon"><Sparkles size={20} /></span><div><h3>Aprofundar somente onde vale a pena</h3><p>{selectedOpportunityIds.size > 0 ? `${selectedOpportunityIds.size} categorias selecionadas manualmente.` : `O Radar selecionará até ${selectedWinners.length} categorias qualificadas.`}</p></div></div>
              <button type="button" className="btn btn-primary btn-lg" disabled={startScan.isPending || selectedWinners.length === 0} onClick={() => void handlePhase2()}>{startScan.isPending ? <span className="spinner spinner-sm spinner-light" /> : <Sparkles size={17} />} Enriquecer Categorias Vencedoras (Fase 2)</button>
            </div>
          ) : null}
        </section>
      ) : (
        <section className="card radar-empty-intro"><Radar size={42} /><div><h2>Seu mapa de oportunidades aparecerá aqui</h2><p>O Radar usa UNKNOWN de forma conservadora: ausência não confirmada nunca é tratada como falha digital.</p></div></section>
      )}

      {phase2Categories.length > 0 ? (
        <section className="card radar-companies-card" aria-labelledby="radar-companies-title">
          <div className="card-header radar-companies-header">
            <div><span className="radar-step-number">3</span><div><h2 id="radar-companies-title">Leads das categorias vencedoras</h2><p>{phase2Categories.join(" · ")}</p></div></div>
            <div className="inline-actions">
              {deepProcessing ? <span className="radar-worker-status"><span className="spinner spinner-sm" /> Enriquecimento em andamento via Worker...</span> : <span className="badge badge-green"><CheckCircle2 size={13} /> Dados atualizados</span>}
              <button type="button" className="btn btn-sm" disabled={selectedCompanyIds.size === 0 || batchEnriching} onClick={() => void handleSelectedEnrichment()}>{batchEnriching ? <span className="spinner spinner-sm" /> : <Sparkles size={15} />} Enriquecer selecionadas ({selectedCompanyIds.size})</button>
            </div>
          </div>

          {radarCompaniesQuery.isLoading ? (
            <LoadingState label="Preparando empresas vencedoras..." />
          ) : radarCompaniesQuery.isError ? (
            <ErrorState message={apiErrorMessage(radarCompaniesQuery.error)} onRetry={() => void radarCompaniesQuery.refetch()} />
          ) : deepStatus === "FAILED" ? (
            <ErrorState message={deepError ?? "O enriquecimento profundo falhou."} onRetry={() => void handlePhase2()} />
          ) : (radarCompaniesQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState title={deepProcessing ? "Worker preparando os leads" : "Nenhuma empresa encontrada nesta execução"} description={deepProcessing ? "As empresas aparecerão automaticamente assim que a pesquisa profunda for persistida." : "Tente outra categoria ou aumente o raio da busca."} />
          ) : (
            <>
              <div className="radar-lead-filters" role="group" aria-label="Filtrar qualidade dos leads">
                {LEAD_FILTERS.map(({ id, label, hint }) => (
                  <button
                    key={id}
                    type="button"
                    title={hint}
                    aria-pressed={leadFilter === id}
                    className={leadFilter === id ? "is-active" : ""}
                    onClick={() => setLeadFilter(id)}
                  >
                    {label} <span className="radar-lead-count">{leadCounts[id]}</span>
                  </button>
                ))}
                <p className="radar-lead-hint">
                  {leadFilter === "gap"
                    ? "Contato confirmado e ausência de site comprovada — o alvo ideal para vender presença digital."
                    : leadFilter === "verified"
                      ? "Site confirmado de verdade: abordagem de redesign, SEO ou automação."
                      : leadFilter === "actionable"
                        ? "Dá para falar com a empresa hoje. Website ainda pode estar não verificado."
                        : "UNKNOWN não é lacuna: só contamos como \"sem site\" quando a ausência foi confirmada."}
                </p>
              </div>

              {visibleCompanies.length === 0 ? (
                <EmptyState
                  title="Nenhuma empresa neste filtro"
                  description="Os dados coletados não atingem este nível de qualidade. Tente 'Todas' para ver o que veio da varredura."
                  action={<button type="button" className="btn btn-sm" onClick={() => setLeadFilter("all")}>Ver todas</button>}
                />
              ) : (
                <div className="radar-company-list">
                  {visibleCompanies.map(({ company, radarCategory }) => {
                    const opportunity = categoryScore(radarCategory, opportunities);
                    const absence = websiteAbsence(company);
                    const veracity =
                      company.websiteStatus === "NOT_FOUND_AFTER_SEARCH" || company.websiteUrl
                        ? { label: absence.label, tone: ABSENCE_TONE[absence.tone] ?? "is-unknown" }
                        : WEBSITE_VERACITY[company.websiteStatus] ?? WEBSITE_VERACITY.UNKNOWN!;
                    const contact = company.phone || company.whatsapp || company.email || company.instagramUrl;
                    return (
                      <article key={company.id} className={`radar-company-row tier-${leadTier(company).toLowerCase()}`}>
                        <label className="radar-company-check"><input type="checkbox" checked={selectedCompanyIds.has(company.id)} onChange={() => toggleCompany(company.id)} /><span className="sr-only">Selecionar {company.name}</span></label>
                        <span className="radar-company-avatar">{company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}</span>
                        <button type="button" className="radar-company-main" onClick={() => setSelectedCompany(company)}><strong>{company.name}</strong><span>{company.category ?? radarCategory}</span><small><MapPin size={13} /> {[company.addressLine, company.district, company.city].filter(Boolean).join(" · ") || "Endereço não informado"}</small></button>
                        <div className="radar-company-contacts">
                          <span className={contact ? "is-confirmed" : ""}><Phone size={14} /> {contact ?? "Sem contato"}</span>
                          <span className={`radar-veracity ${veracity.tone}`} title={absence.hint}><Globe size={14} /> {veracity.label}</span>
                        </div>
                        <div className="radar-company-score"><span>Score da categoria</span><strong className={opportunity ? scoreClass(opportunity) : "radar-score-unknown"}>{opportunity?.opportunityScore ?? "—"}</strong></div>
                        <div className="radar-company-actions">
                          {company.googleMapsUrl ? (
                            <a
                              className="radar-maps-button"
                              href={company.googleMapsUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              title="Conferir contatos e site no Google Maps"
                            >
                              <Map size={15} /> Google Maps
                            </a>
                          ) : null}
                          <button type="button" className="radar-detail-button" onClick={() => setSelectedCompany(company)}>Ver evidências <ArrowRight size={15} /></button>
                          {/* O Radar terminava aqui: achava a empresa, mostrava as
                              evidências e não deixava fazer nada com ela. Quem
                              quisesse abordar precisava copiar o nome, ir em
                              Empresas e procurar de novo. A ficha é onde estão o
                              contato, o CRM e a proposta — o lead precisa chegar
                              nela em um clique. */}
                          <Link className="radar-open-button" to={`/app/companies/${company.id}`}>
                            Abrir ficha <ArrowUpRight size={15} />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      ) : null}

      <RadarEvidenceDrawer company={selectedCompany} onClose={closeEvidence} />
      <ConfirmDialog
        open={cleanupOpen}
        title="Limpar histórico do Radar?"
        description="Isso removerá pesquisas do Radar, pesquisas de demonstração, KPIs de mercado e empresas que não pertencem a nenhuma pesquisa real. Dados compartilhados e contatos manuais serão preservados."
        confirmLabel="Limpar dados do Radar"
        tone="danger"
        loading={clearRadarHistory.isPending}
        onClose={() => setCleanupOpen(false)}
        onConfirm={() => void handleClearHistory()}
      />
    </main>
  );
}
