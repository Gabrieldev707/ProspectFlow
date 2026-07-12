import {
  CONFIDENCE_LABELS,
  ConfidenceLevel,
  OPPORTUNITY_STATUS_LABELS,
  OpportunityPriority,
  OpportunityStatus,
  RecommendedService
} from "@prospectflow/shared";
import { RotateCcw, Search } from "lucide-react";
import { PRIORITY_LABELS, SERVICE_LABELS } from "../lib/labels.js";

export interface OpportunityFilterValues {
  search: string;
  category: string;
  city: string;
  district: string;
  state: string;
  minScore: string;
  maxScore: string;
  priority: string;
  confidence: string;
  recommendedService: string;
  status: string;
  hasWebsite: string;
  websiteHealth: string;
  hasPhone: string;
  hasWhatsapp: string;
  hasInstagram: string;
  favorite: string;
  minReviews: string;
  lastActivityFrom: string;
  lastActivityTo: string;
  noContactDays: string;
  sortBy: string;
  sortOrder: string;
}

interface OpportunityFiltersProps {
  values: OpportunityFilterValues;
  active: boolean;
  onChange<K extends keyof OpportunityFilterValues>(
    key: K,
    value: OpportunityFilterValues[K]
  ): void;
  onClear(): void;
}

const BOOLEAN_OPTIONS = [
  { value: "", label: "Indiferente" },
  { value: "true", label: "Sim" },
  { value: "false", label: "Não" }
];

export function OpportunityFilters({
  values,
  active,
  onChange,
  onClear
}: OpportunityFiltersProps) {
  return (
    <section className="card opportunity-filter-card" aria-label="Filtros de oportunidades">
      <div className="card-body section-stack">
        <div className="filter-bar filter-bar-enhanced">
          <div className="field grow">
            <label htmlFor="opportunity-search">Buscar oportunidade</label>
            <div className="input-with-icon">
              <Search size={16} aria-hidden="true" />
              <input id="opportunity-search" className="input" type="search" value={values.search} placeholder="Empresa, segmento ou cidade" onChange={(event) => onChange("search", event.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="opportunity-status">Etapa</label>
            <select id="opportunity-status" className="select" value={values.status} onChange={(event) => onChange("status", event.target.value)}>
              <option value="">Todas</option>
              {Object.values(OpportunityStatus).map((status) => <option key={status} value={status}>{OPPORTUNITY_STATUS_LABELS[status]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="opportunity-service">Serviço</label>
            <select id="opportunity-service" className="select" value={values.recommendedService} onChange={(event) => onChange("recommendedService", event.target.value)}>
              <option value="">Todos</option>
              {Object.values(RecommendedService).map((service) => <option key={service} value={service}>{SERVICE_LABELS[service]}</option>)}
            </select>
          </div>
          <button type="button" className="btn" onClick={onClear} disabled={!active}><RotateCcw size={14} /> Limpar</button>
        </div>

        <details className="advanced-filters">
          <summary>Filtros avançados</summary>
          <div className="advanced-filter-grid">
            <div className="field"><label htmlFor="opportunity-category">Categoria</label><input id="opportunity-category" className="input" value={values.category} onChange={(event) => onChange("category", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-city">Cidade</label><input id="opportunity-city" className="input" value={values.city} onChange={(event) => onChange("city", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-district">Bairro</label><input id="opportunity-district" className="input" value={values.district} onChange={(event) => onChange("district", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-state">Estado</label><input id="opportunity-state" className="input" value={values.state} onChange={(event) => onChange("state", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-min-score">Score mínimo</label><input id="opportunity-min-score" className="input" type="number" min="0" max="100" value={values.minScore} onChange={(event) => onChange("minScore", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-max-score">Score máximo</label><input id="opportunity-max-score" className="input" type="number" min="0" max="100" value={values.maxScore} onChange={(event) => onChange("maxScore", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-priority">Prioridade</label><select id="opportunity-priority" className="select" value={values.priority} onChange={(event) => onChange("priority", event.target.value)}><option value="">Todas</option>{Object.values(OpportunityPriority).map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}</select></div>
            <div className="field"><label htmlFor="opportunity-confidence">Confiança</label><select id="opportunity-confidence" className="select" value={values.confidence} onChange={(event) => onChange("confidence", event.target.value)}><option value="">Todas</option>{Object.values(ConfidenceLevel).map((confidence) => <option key={confidence} value={confidence}>{CONFIDENCE_LABELS[confidence]}</option>)}</select></div>
            <div className="field"><label htmlFor="opportunity-website">Possui site</label><select id="opportunity-website" className="select" value={values.hasWebsite} onChange={(event) => onChange("hasWebsite", event.target.value)}>{BOOLEAN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
            <div className="field"><label htmlFor="opportunity-health">Saúde do site</label><select id="opportunity-health" className="select" value={values.websiteHealth} onChange={(event) => onChange("websiteHealth", event.target.value)}><option value="">Indiferente</option><option value="weak">Site fraco</option><option value="down">Fora do ar</option></select></div>
            {(["hasPhone", "hasWhatsapp", "hasInstagram", "favorite"] as const).map((key) => <div className="field" key={key}><label htmlFor={`opportunity-${key}`}>{key === "hasPhone" ? "Telefone" : key === "hasWhatsapp" ? "WhatsApp" : key === "hasInstagram" ? "Instagram" : "Favorita"}</label><select id={`opportunity-${key}`} className="select" value={values[key]} onChange={(event) => onChange(key, event.target.value)}>{BOOLEAN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>)}
            <div className="field"><label htmlFor="opportunity-reviews">Avaliações mínimas</label><input id="opportunity-reviews" className="input" type="number" min="0" value={values.minReviews} onChange={(event) => onChange("minReviews", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-inactive">Sem contato há (dias)</label><input id="opportunity-inactive" className="input" type="number" min="1" value={values.noContactDays} onChange={(event) => onChange("noContactDays", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-activity-from">Atividade desde</label><input id="opportunity-activity-from" className="input" type="date" value={values.lastActivityFrom} onChange={(event) => onChange("lastActivityFrom", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-activity-to">Atividade até</label><input id="opportunity-activity-to" className="input" type="date" value={values.lastActivityTo} onChange={(event) => onChange("lastActivityTo", event.target.value)} /></div>
            <div className="field"><label htmlFor="opportunity-sort">Ordenar por</label><select id="opportunity-sort" className="select" value={values.sortBy} onChange={(event) => onChange("sortBy", event.target.value)}><option value="score">Score</option><option value="createdAt">Mais recente</option><option value="name">Nome</option><option value="reviewsCount">Avaliações</option><option value="rating">Nota</option><option value="lastActivity">Última atividade</option><option value="inactivity">Tempo sem contato</option></select></div>
            <div className="field"><label htmlFor="opportunity-order">Ordem</label><select id="opportunity-order" className="select" value={values.sortOrder} onChange={(event) => onChange("sortOrder", event.target.value)}><option value="desc">Decrescente</option><option value="asc">Crescente</option></select></div>
          </div>
        </details>
      </div>
    </section>
  );
}
