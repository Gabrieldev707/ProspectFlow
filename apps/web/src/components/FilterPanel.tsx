import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";

interface FilterPanelProps {
  title: string;
  description: string;
  primary: ReactNode;
  activeCount: number;
  onClear(): void;
  advanced?: ReactNode;
  advancedActiveCount?: number;
  advancedLabel?: string;
  advancedHint?: string;
  resultLabel?: string;
  compact?: boolean;
}

export function FilterPanel({
  title,
  description,
  primary,
  activeCount,
  onClear,
  advanced,
  advancedActiveCount = 0,
  advancedLabel = "Filtros avançados",
  advancedHint = "Refine os resultados com mais critérios",
  resultLabel,
  compact = false
}: FilterPanelProps) {
  return (
    <section
      className={`system-filter-panel ${compact ? "is-compact" : ""}`}
      aria-label={title}
    >
      <header className="system-filter-header">
        <span className="system-filter-icon" aria-hidden="true">
          <SlidersHorizontal size={17} />
        </span>
        <div className="system-filter-heading">
          <strong>{title}</strong>
          <span>{description}</span>
        </div>
        <div className="system-filter-meta">
          {resultLabel ? <span className="system-filter-result">{resultLabel}</span> : null}
          {activeCount > 0 ? (
            <span className="system-filter-active">
              {activeCount} {activeCount === 1 ? "filtro ativo" : "filtros ativos"}
            </span>
          ) : (
            <span className="system-filter-idle">Nenhum filtro aplicado</span>
          )}
          <button
            type="button"
            className="btn btn-sm system-filter-clear"
            onClick={onClear}
            disabled={activeCount === 0}
          >
            <RotateCcw size={13} />
            Limpar
          </button>
        </div>
      </header>

      <div className="system-filter-primary">{primary}</div>

      {advanced ? (
        <details
          className="system-filter-advanced"
          open={advancedActiveCount > 0 || undefined}
        >
          <summary>
            <span>
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>
                <strong>{advancedLabel}</strong>
                <small>{advancedHint}</small>
              </span>
            </span>
            <span className="system-filter-summary-meta">
              {advancedActiveCount > 0 ? (
                <span className="system-filter-active">
                  {advancedActiveCount} {advancedActiveCount === 1 ? "ativo" : "ativos"}
                </span>
              ) : null}
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </summary>
          <div className="system-filter-advanced-content">{advanced}</div>
        </details>
      ) : null}
    </section>
  );
}
