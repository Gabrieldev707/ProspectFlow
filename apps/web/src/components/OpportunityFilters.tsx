import {
  CONFIDENCE_LABELS,
  ConfidenceLevel,
  OPPORTUNITY_STATUS_LABELS,
  OpportunityPriority,
  OpportunityStatus,
  RecommendedService
} from "@prospectflow/shared";
import { Search, Star } from "lucide-react";
import { PRIORITY_LABELS, SERVICE_LABELS } from "../lib/labels.js";
import { FilterPanel } from "./FilterPanel.js";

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
  hasEmail: string;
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
] as const;

const ADVANCED_FILTER_KEYS = [
  "category",
  "city",
  "district",
  "state",
  "minScore",
  "maxScore",
  "priority",
  "confidence",
  "hasWebsite",
  "websiteHealth",
  "hasPhone",
  "hasWhatsapp",
  "hasInstagram",
  "hasEmail",
  "minReviews",
  "lastActivityFrom",
  "lastActivityTo",
  "noContactDays"
] as const satisfies readonly (keyof OpportunityFilterValues)[];

export function OpportunityFilters({
  values,
  active: _active,
  onChange,
  onClear
}: OpportunityFiltersProps) {
  const advancedActiveCount = ADVANCED_FILTER_KEYS.filter((key) => values[key]).length;
  const activeCount =
    advancedActiveCount +
    Number(Boolean(values.search)) +
    Number(Boolean(values.status)) +
    Number(Boolean(values.recommendedService)) +
    Number(Boolean(values.favorite));

  return (
    <FilterPanel
      title="Priorizar oportunidades"
      description="Filtre primeiro pela etapa e pelo serviço; use os sinais avançados para montar sua lista de ataque."
      activeCount={activeCount}
      advancedActiveCount={advancedActiveCount}
      advancedLabel="Critérios comerciais"
      advancedHint="Potencial, presença digital, contato e atividade"
      onClear={onClear}
      primary={
        <>
          <div className="field system-filter-search">
            <label htmlFor="opportunity-search">Buscar oportunidade</label>
            <div className="input-with-icon">
              <Search size={16} aria-hidden="true" />
              <input id="opportunity-search" className="input" type="search" value={values.search} placeholder="Empresa, segmento ou cidade" onChange={(event) => onChange("search", event.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="opportunity-status">Etapa do funil</label>
            <select id="opportunity-status" className="select" value={values.status} onChange={(event) => onChange("status", event.target.value)}>
              <option value="">Todas as etapas</option>
              {Object.values(OpportunityStatus).map((status) => <option key={status} value={status}>{OPPORTUNITY_STATUS_LABELS[status]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="opportunity-service">Serviço recomendado</label>
            <select id="opportunity-service" className="select" value={values.recommendedService} onChange={(event) => onChange("recommendedService", event.target.value)}>
              <option value="">Todos os serviços</option>
              {Object.values(RecommendedService).map((service) => <option key={service} value={service}>{SERVICE_LABELS[service]}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="opportunity-favorite-quick">Favoritas</label>
            <label className="system-filter-toggle" htmlFor="opportunity-favorite-quick">
              <input id="opportunity-favorite-quick" type="checkbox" checked={values.favorite === "true"} onChange={(event) => onChange("favorite", event.target.checked ? "true" : "")} />
              <span><Star size={14} aria-hidden="true" /> Somente favoritas</span>
            </label>
          </div>
          <div className="field">
            <label htmlFor="opportunity-sort">Ordenação</label>
            <div className="system-filter-sort-pair">
              <select id="opportunity-sort" className="select" value={values.sortBy} onChange={(event) => onChange("sortBy", event.target.value)}>
                <option value="score">Score</option>
                <option value="createdAt">Mais recente</option>
                <option value="name">Nome</option>
                <option value="reviewsCount">Avaliações</option>
                <option value="rating">Nota</option>
                <option value="lastActivity">Última atividade</option>
                <option value="inactivity">Tempo sem contato</option>
              </select>
              <select className="select" aria-label="Direção da ordenação" value={values.sortOrder} onChange={(event) => onChange("sortOrder", event.target.value)}>
                <option value="desc">↓</option>
                <option value="asc">↑</option>
              </select>
            </div>
          </div>
        </>
      }
      advanced={
        <div className="system-filter-groups">
          <fieldset className="system-filter-group">
            <legend>Localização</legend>
            <div className="system-filter-group-fields">
              {(["category", "city", "district", "state"] as const).map((key) => (
                <div className="field" key={key}>
                  <label htmlFor={`opportunity-${key}`}>{key === "category" ? "Categoria" : key === "city" ? "Cidade" : key === "district" ? "Bairro" : "Estado"}</label>
                  <input id={`opportunity-${key}`} className="input" value={values[key]} onChange={(event) => onChange(key, event.target.value)} />
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Potencial comercial</legend>
            <div className="system-filter-group-fields">
              <div className="field"><label htmlFor="opportunity-min-score">Score mínimo</label><input id="opportunity-min-score" className="input" type="number" min="0" max="100" value={values.minScore} onChange={(event) => onChange("minScore", event.target.value)} /></div>
              <div className="field"><label htmlFor="opportunity-max-score">Score máximo</label><input id="opportunity-max-score" className="input" type="number" min="0" max="100" value={values.maxScore} onChange={(event) => onChange("maxScore", event.target.value)} /></div>
              <div className="field"><label htmlFor="opportunity-priority">Prioridade</label><select id="opportunity-priority" className="select" value={values.priority} onChange={(event) => onChange("priority", event.target.value)}><option value="">Todas</option>{Object.values(OpportunityPriority).map((priority) => <option key={priority} value={priority}>{PRIORITY_LABELS[priority]}</option>)}</select></div>
              <div className="field"><label htmlFor="opportunity-confidence">Confiança</label><select id="opportunity-confidence" className="select" value={values.confidence} onChange={(event) => onChange("confidence", event.target.value)}><option value="">Todas</option>{Object.values(ConfidenceLevel).map((confidence) => <option key={confidence} value={confidence}>{CONFIDENCE_LABELS[confidence]}</option>)}</select></div>
              <div className="field"><label htmlFor="opportunity-reviews">Avaliações mínimas</label><input id="opportunity-reviews" className="input" type="number" min="0" value={values.minReviews} onChange={(event) => onChange("minReviews", event.target.value)} /></div>
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Presença e contato</legend>
            <div className="system-filter-group-fields">
              <div className="field"><label htmlFor="opportunity-website">Possui site</label><select id="opportunity-website" className="select" value={values.hasWebsite} onChange={(event) => onChange("hasWebsite", event.target.value)}>{BOOLEAN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
              <div className="field"><label htmlFor="opportunity-health">Saúde do site</label><select id="opportunity-health" className="select" value={values.websiteHealth} onChange={(event) => onChange("websiteHealth", event.target.value)}><option value="">Indiferente</option><option value="weak">Site fraco</option><option value="down">Fora do ar</option></select></div>
              {(
                [
                  ["hasPhone", "Telefone"],
                  ["hasWhatsapp", "WhatsApp"],
                  ["hasInstagram", "Instagram"],
                  ["hasEmail", "E-mail"]
                ] as const
              ).map(([key, label]) => <div className="field" key={key}><label htmlFor={`opportunity-${key}`}>{label}</label><select id={`opportunity-${key}`} className="select" value={values[key]} onChange={(event) => onChange(key, event.target.value)}>{BOOLEAN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>)}
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Atividade comercial</legend>
            <div className="system-filter-group-fields">
              <div className="field"><label htmlFor="opportunity-inactive">Sem contato há (dias)</label><input id="opportunity-inactive" className="input" type="number" min="1" value={values.noContactDays} onChange={(event) => onChange("noContactDays", event.target.value)} /></div>
              <div className="field"><label htmlFor="opportunity-activity-from">Atividade desde</label><input id="opportunity-activity-from" className="input" type="date" value={values.lastActivityFrom} onChange={(event) => onChange("lastActivityFrom", event.target.value)} /></div>
              <div className="field"><label htmlFor="opportunity-activity-to">Atividade até</label><input id="opportunity-activity-to" className="input" type="date" value={values.lastActivityTo} onChange={(event) => onChange("lastActivityTo", event.target.value)} /></div>
            </div>
          </fieldset>
        </div>
      }
    />
  );
}
