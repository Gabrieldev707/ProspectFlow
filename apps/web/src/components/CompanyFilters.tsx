import { BusinessStatus, SearchDataSource } from "@prospectflow/shared";
import { ChevronDown, RotateCcw, Search, SlidersHorizontal } from "lucide-react";

export interface CompanyFilterValues {
  search: string;
  category: string;
  subCategory: string;
  city: string;
  district: string;
  state: string;
  hasPhone: string;
  hasWhatsapp: string;
  hasWebsite: string;
  hasInstagram: string;
  minRating: string;
  minReviews: string;
  source: string;
  dataSource: string;
  businessStatus: string;
  analyzed: string;
  collectedFrom: string;
  collectedTo: string;
  sortBy: string;
  sortOrder: string;
}

interface CompanyFiltersProps {
  values: CompanyFilterValues;
  active: boolean;
  onChange<K extends keyof CompanyFilterValues>(
    key: K,
    value: CompanyFilterValues[K]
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
  "subCategory",
  "city",
  "district",
  "state",
  "hasPhone",
  "hasWhatsapp",
  "hasInstagram",
  "minRating",
  "minReviews",
  "source",
  "dataSource",
  "businessStatus",
  "analyzed",
  "collectedFrom",
  "collectedTo"
] as const satisfies readonly (keyof CompanyFilterValues)[];

const LOCATION_FILTERS = [
  { key: "category", label: "Categoria" },
  { key: "subCategory", label: "Subcategoria" },
  { key: "city", label: "Cidade" },
  { key: "district", label: "Bairro" },
  { key: "state", label: "Estado" }
] as const;

const CONTACT_FILTERS = [
  { key: "hasPhone", label: "Telefone" },
  { key: "hasWhatsapp", label: "WhatsApp" },
  { key: "hasInstagram", label: "Instagram" }
] as const;

export function CompanyFilters({
  values,
  active,
  onChange,
  onClear
}: CompanyFiltersProps) {
  const advancedActiveCount = ADVANCED_FILTER_KEYS.filter((key) => values[key]).length;

  return (
    <section className="card company-filter-card" aria-label="Filtros de empresas">
      <div className="company-filter-main">
        <div className="field company-filter-search">
          <label htmlFor="company-search">Buscar na base</label>
          <div className="input-with-icon">
            <Search size={16} aria-hidden="true" />
            <input
              id="company-search"
              className="input"
              type="search"
              value={values.search}
              placeholder="Nome, segmento, bairro ou cidade"
              onChange={(event) => onChange("search", event.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="company-website">Possui site</label>
          <select
            id="company-website"
            className="select"
            value={values.hasWebsite}
            onChange={(event) => onChange("hasWebsite", event.target.value)}
          >
            {BOOLEAN_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="company-sort">Ordenar por</label>
          <select
            id="company-sort"
            className="select"
            value={values.sortBy}
            onChange={(event) => onChange("sortBy", event.target.value)}
          >
            <option value="createdAt">Mais recentes</option>
            <option value="name">Nome</option>
            <option value="rating">Melhor nota</option>
            <option value="reviewsCount">Mais avaliações</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="company-order">Ordem</label>
          <select
            id="company-order"
            className="select"
            value={values.sortOrder}
            onChange={(event) => onChange("sortOrder", event.target.value)}
          >
            <option value="desc">Decrescente</option>
            <option value="asc">Crescente</option>
          </select>
        </div>
        <button
          type="button"
          className="btn company-filter-clear"
          onClick={onClear}
          disabled={!active}
        >
          <RotateCcw size={14} /> Limpar
        </button>
      </div>

      <details className="company-advanced-filters">
        <summary>
          <span className="company-filter-summary-label">
            <SlidersHorizontal size={15} aria-hidden="true" />
            Mais filtros
          </span>
          <span className="company-filter-summary-meta">
            {advancedActiveCount > 0 ? (
              <span className="company-filter-count">
                {advancedActiveCount} {advancedActiveCount === 1 ? "ativo" : "ativos"}
              </span>
            ) : (
              <span>Localização, contatos e origem</span>
            )}
            <ChevronDown className="company-filter-chevron" size={16} aria-hidden="true" />
          </span>
        </summary>
        <div className="advanced-filter-grid company-advanced-filter-grid">
          {LOCATION_FILTERS.map(({ key, label }) => (
            <div className="field" key={key}>
              <label htmlFor={`company-${key}`}>{label}</label>
              <input
                id={`company-${key}`}
                className="input"
                value={values[key]}
                onChange={(event) => onChange(key, event.target.value)}
              />
            </div>
          ))}
          {CONTACT_FILTERS.map(({ key, label }) => (
            <div className="field" key={key}>
              <label htmlFor={`company-${key}`}>{label}</label>
              <select
                id={`company-${key}`}
                className="select"
                value={values[key]}
                onChange={(event) => onChange(key, event.target.value)}
              >
                {BOOLEAN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          ))}
          <div className="field">
            <label htmlFor="company-rating">Nota mínima</label>
            <input
              id="company-rating"
              className="input"
              type="number"
              min="0"
              max="5"
              step="0.1"
              value={values.minRating}
              onChange={(event) => onChange("minRating", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="company-reviews">Avaliações mínimas</label>
            <input
              id="company-reviews"
              className="input"
              type="number"
              min="0"
              value={values.minReviews}
              onChange={(event) => onChange("minReviews", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="company-source">Provider</label>
            <input
              id="company-source"
              className="input"
              value={values.source}
              placeholder="google"
              onChange={(event) => onChange("source", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="company-data-source">Fonte da pesquisa</label>
            <select
              id="company-data-source"
              className="select"
              value={values.dataSource}
              onChange={(event) => onChange("dataSource", event.target.value)}
            >
              <option value="">Todas</option>
              {Object.values(SearchDataSource).map((source) => (
                <option key={source} value={source}>{source}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="company-status">Status do negócio</label>
            <select
              id="company-status"
              className="select"
              value={values.businessStatus}
              onChange={(event) => onChange("businessStatus", event.target.value)}
            >
              <option value="">Todos</option>
              {Object.values(BusinessStatus).map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="company-analyzed">Analisada</label>
            <select
              id="company-analyzed"
              className="select"
              value={values.analyzed}
              onChange={(event) => onChange("analyzed", event.target.value)}
            >
              {BOOLEAN_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="company-from">Coletada desde</label>
            <input
              id="company-from"
              className="input"
              type="date"
              value={values.collectedFrom}
              onChange={(event) => onChange("collectedFrom", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="company-to">Coletada até</label>
            <input
              id="company-to"
              className="input"
              type="date"
              value={values.collectedTo}
              onChange={(event) => onChange("collectedTo", event.target.value)}
            />
          </div>
        </div>
      </details>
    </section>
  );
}
