import { BusinessStatus, SearchDataSource } from "@prospectflow/shared";
import { Search } from "lucide-react";
import { FilterPanel } from "./FilterPanel.js";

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

const BUSINESS_STATUS_LABELS: Record<string, string> = {
  OPERATIONAL: "Em operação",
  CLOSED_TEMPORARILY: "Fechado temporariamente",
  CLOSED_PERMANENTLY: "Fechado permanentemente",
  UNKNOWN: "Não confirmado"
};

function enumLabel(value: string): string {
  return value
    .toLocaleLowerCase("pt-BR")
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toLocaleUpperCase("pt-BR"));
}

export function CompanyFilters({
  values,
  active: _active,
  onChange,
  onClear
}: CompanyFiltersProps) {
  const advancedActiveCount = ADVANCED_FILTER_KEYS.filter((key) => values[key]).length;
  const activeCount =
    advancedActiveCount + Number(Boolean(values.search)) + Number(Boolean(values.hasWebsite));

  return (
    <FilterPanel
      title="Explorar base de empresas"
      description="Comece pelo nome ou presença digital; abra os critérios extras quando precisar segmentar."
      activeCount={activeCount}
      advancedActiveCount={advancedActiveCount}
      advancedLabel="Segmentação detalhada"
      advancedHint="Localização, contatos, reputação, origem e período"
      onClear={onClear}
      primary={
        <>
          <div className="field system-filter-search">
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
            <label htmlFor="company-website">Presença digital</label>
            <select
              id="company-website"
              className="select"
              value={values.hasWebsite}
              onChange={(event) => onChange("hasWebsite", event.target.value)}
            >
              <option value="">Com ou sem site</option>
              <option value="true">Possui site</option>
              <option value="false">Sem site</option>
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
            <label htmlFor="company-order">Direção</label>
            <select
              id="company-order"
              className="select"
              value={values.sortOrder}
              onChange={(event) => onChange("sortOrder", event.target.value)}
            >
              <option value="desc">Maior primeiro</option>
              <option value="asc">Menor primeiro</option>
            </select>
          </div>
        </>
      }
      advanced={
        <div className="system-filter-groups">
          <fieldset className="system-filter-group">
            <legend>Localização e segmento</legend>
            <div className="system-filter-group-fields">
              {([
                ["category", "Categoria"],
                ["subCategory", "Subcategoria"],
                ["city", "Cidade"],
                ["district", "Bairro"],
                ["state", "Estado"]
              ] as const).map(([key, label]) => (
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
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Contato e cobertura</legend>
            <div className="system-filter-group-fields">
              {([
                ["hasPhone", "Telefone"],
                ["hasWhatsapp", "WhatsApp"],
                ["hasInstagram", "Instagram"],
                ["analyzed", "Já analisada"]
              ] as const).map(([key, label]) => (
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
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Reputação e origem</legend>
            <div className="system-filter-group-fields">
              <div className="field">
                <label htmlFor="company-rating">Nota mínima</label>
                <input id="company-rating" className="input" type="number" min="0" max="5" step="0.1" value={values.minRating} onChange={(event) => onChange("minRating", event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="company-reviews">Avaliações mínimas</label>
                <input id="company-reviews" className="input" type="number" min="0" value={values.minReviews} onChange={(event) => onChange("minReviews", event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="company-source">Provedor</label>
                <input id="company-source" className="input" value={values.source} placeholder="Ex.: Geoapify" onChange={(event) => onChange("source", event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="company-data-source">Fonte da pesquisa</label>
                <select id="company-data-source" className="select" value={values.dataSource} onChange={(event) => onChange("dataSource", event.target.value)}>
                  <option value="">Todas as fontes</option>
                  {Object.values(SearchDataSource).map((source) => <option key={source} value={source}>{enumLabel(source)}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="company-status">Situação do negócio</label>
                <select id="company-status" className="select" value={values.businessStatus} onChange={(event) => onChange("businessStatus", event.target.value)}>
                  <option value="">Todas as situações</option>
                  {Object.values(BusinessStatus).map((status) => <option key={status} value={status}>{BUSINESS_STATUS_LABELS[status] ?? enumLabel(status)}</option>)}
                </select>
              </div>
            </div>
          </fieldset>

          <fieldset className="system-filter-group">
            <legend>Período de coleta</legend>
            <div className="system-filter-group-fields">
              <div className="field">
                <label htmlFor="company-from">Coletada desde</label>
                <input id="company-from" className="input" type="date" value={values.collectedFrom} onChange={(event) => onChange("collectedFrom", event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="company-to">Coletada até</label>
                <input id="company-to" className="input" type="date" value={values.collectedTo} onChange={(event) => onChange("collectedTo", event.target.value)} />
              </div>
            </div>
          </fieldset>
        </div>
      }
    />
  );
}
