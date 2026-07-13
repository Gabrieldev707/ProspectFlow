import { AlertCircle, BarChart3, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import type {
  InsightBreakdown,
  InsightDimension,
  OutcomeMetrics
} from "@prospectflow/shared";
import { EmptyState } from "./states.js";

interface LearningBreakdownExplorerProps {
  breakdowns: InsightBreakdown[];
  minSample: number;
}

function formatRate(value: number | null): string {
  return value === null ? "Em formação" : `${Math.round(value * 100)}%`;
}

function formatMoney(value: number | null): string {
  return value === null
    ? "Em formação"
    : value.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 0
      });
}

function displayLabel(value: string): string {
  if (!/^[A-Z0-9_\s-]+$/.test(value)) return value;
  return value
    .toLocaleLowerCase("pt-BR")
    .replaceAll("_", " ")
    .replace(/(^|\s)\S/g, (letter) => letter.toLocaleUpperCase("pt-BR"));
}

function sampleProgress(metrics: OutcomeMetrics, minSample: number): number {
  return Math.min(100, Math.round((metrics.total / Math.max(minSample, 1)) * 100));
}

export function LearningBreakdownExplorer({
  breakdowns,
  minSample
}: LearningBreakdownExplorerProps) {
  const initialDimension =
    breakdowns.find((breakdown) => breakdown.anySignal)?.dimension ??
    breakdowns[0]?.dimension ??
    "segment";
  const [activeDimension, setActiveDimension] =
    useState<InsightDimension>(initialDimension);
  const activeBreakdown =
    breakdowns.find((breakdown) => breakdown.dimension === activeDimension) ??
    breakdowns[0];

  return (
    <section className="learning-explorer" aria-labelledby="learning-explorer-title">
      <div className="learning-section-heading">
        <div>
          <span className="eyebrow">Comparação orientada por resultado</span>
          <h2 id="learning-explorer-title">Onde sua abordagem funciona melhor</h2>
          <p>Escolha uma dimensão para comparar volume, resposta, reuniões e fechamento.</p>
        </div>
        <span className="learning-confidence-key">
          <CheckCircle2 size={15} /> Sinal confiável após {minSample} registros
        </span>
      </div>

      <div className="learning-dimension-tabs" role="tablist" aria-label="Dimensão de análise">
        {breakdowns.map((breakdown) => (
          <button
            key={breakdown.dimension}
            type="button"
            role="tab"
            aria-selected={breakdown.dimension === activeDimension}
            className={breakdown.dimension === activeDimension ? "is-active" : ""}
            onClick={() => setActiveDimension(breakdown.dimension)}
          >
            <span>{breakdown.label.replace(/^Por /, "")}</span>
            {breakdown.anySignal ? (
              <CheckCircle2 size={13} aria-label="Possui sinal confiável" />
            ) : null}
          </button>
        ))}
      </div>

      {!activeBreakdown || activeBreakdown.buckets.length === 0 ? (
        <EmptyState
          title="Nenhum resultado para comparar"
          description="As comparações aparecem conforme as oportunidades avançam pelo CRM."
        />
      ) : (
        <div className="learning-bucket-grid" role="tabpanel">
          {activeBreakdown.buckets.map((bucket) => {
            const progress = sampleProgress(bucket.metrics, minSample);
            return (
              <article
                key={bucket.key}
                className={`learning-bucket-card ${
                  bucket.metrics.sufficientSample ? "has-signal" : "is-forming"
                }`}
              >
                <header>
                  <span className="learning-bucket-icon" aria-hidden="true">
                    <BarChart3 size={16} />
                  </span>
                  <div>
                    <strong>{displayLabel(bucket.label)}</strong>
                    <span>
                      {bucket.metrics.total} registro{bucket.metrics.total === 1 ? "" : "s"}
                    </span>
                  </div>
                  {bucket.metrics.sufficientSample ? (
                    <span className="learning-signal-badge is-ready">
                      <CheckCircle2 size={12} /> Confiável
                    </span>
                  ) : (
                    <span className="learning-signal-badge">
                      <AlertCircle size={12} /> {bucket.metrics.samplesUntilSignal} faltam
                    </span>
                  )}
                </header>

                <div className="learning-sample-track" aria-label={`${progress}% da amostra mínima`}>
                  <span style={{ width: `${progress}%` }} />
                </div>

                <dl className="learning-bucket-metrics">
                  <div><dt>Resposta</dt><dd>{formatRate(bucket.metrics.responseRate)}</dd></div>
                  <div><dt>Reunião</dt><dd>{formatRate(bucket.metrics.meetingRate)}</dd></div>
                  <div><dt>Fechamento</dt><dd>{formatRate(bucket.metrics.closeRate)}</dd></div>
                  <div><dt>Ticket ganho</dt><dd>{formatMoney(bucket.metrics.avgWonTicket)}</dd></div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
