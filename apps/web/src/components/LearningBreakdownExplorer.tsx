import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  FileText,
  LockKeyhole,
  MessageCircle,
  Trophy,
  UsersRound
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import type {
  InsightBreakdown,
  InsightDimension
} from "@prospectflow/shared";
import { EmptyState } from "./states.js";

interface LearningBreakdownExplorerProps {
  breakdowns: InsightBreakdown[];
  minSample: number;
}

const FUNNEL_STAGES = [
  { key: "contacted", label: "Contatadas", icon: UsersRound, tone: "contacted" },
  { key: "replied", label: "Responderam", icon: MessageCircle, tone: "replied" },
  { key: "meetings", label: "Reuniões", icon: CalendarCheck2, tone: "meetings" },
  { key: "proposals", label: "Propostas", icon: FileText, tone: "proposals" },
  { key: "won", label: "Ganhas", icon: Trophy, tone: "won" }
] as const;

const DIMENSION_NAMES: Record<InsightDimension, string> = {
  segment: "Segmento",
  channel: "Canal de abordagem",
  service: "Serviço recomendado",
  scoreBand: "Faixa de score",
  hasWebsite: "Presença digital"
};

function formatRate(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function formatMoney(value: number | null): string {
  return value === null
    ? "—"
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

function progress(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((value / total) * 100));
}

function dimensionName(breakdown: InsightBreakdown): string {
  return DIMENSION_NAMES[breakdown.dimension];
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
  const reliableBuckets =
    activeBreakdown?.buckets.filter((bucket) => bucket.metrics.sufficientSample).length ?? 0;
  const totalRecords =
    activeBreakdown?.buckets.reduce((total, bucket) => total + bucket.metrics.total, 0) ?? 0;
  const largestSample = Math.max(
    1,
    ...(activeBreakdown?.buckets.map((bucket) => bucket.metrics.total) ?? [])
  );

  return (
    <section className="learning-explorer" aria-labelledby="learning-explorer-title">
      <div className="learning-section-heading">
        <div>
          <span className="eyebrow">Comparação orientada por resultado</span>
          <h2 id="learning-explorer-title">Descubra onde seu funil avança melhor</h2>
          <p>
            Compare um recorte por vez e acompanhe quantas oportunidades chegaram a
            contato, resposta, reunião e ganho.
          </p>
        </div>
        <span className="learning-confidence-key">
          <CheckCircle2 size={15} /> Taxas liberadas com {minSample} registros no grupo
        </span>
      </div>

      <div className="learning-comparison-guide" aria-label="Como interpretar a comparação">
        <div><span>1</span><p><strong>Escolha o recorte</strong>Segmento, canal, serviço, score ou presença digital.</p></div>
        <ArrowRight size={15} aria-hidden="true" />
        <div><span>2</span><p><strong>Leia o funil</strong>As barras mostram volume real, sem estimar conversão.</p></div>
        <ArrowRight size={15} aria-hidden="true" />
        <div><span>3</span><p><strong>Procure o selo</strong>Compare taxas somente nos grupos marcados como confiáveis.</p></div>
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
            <span>{dimensionName(breakdown)}</span>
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
        <div
          className="learning-results-comparison"
          role="tabpanel"
          aria-label={`Comparação por ${dimensionName(activeBreakdown)}`}
        >
          <div className="learning-comparison-summary">
            <div>
              <span className="learning-summary-icon" aria-hidden="true"><BarChart3 size={17} /></span>
              <div>
                <span>Comparando agora</span>
                <strong>{dimensionName(activeBreakdown)}</strong>
              </div>
            </div>
            <dl>
              <div><dt>Resultados observados</dt><dd>{totalRecords}</dd></div>
              <div><dt>Grupos encontrados</dt><dd>{activeBreakdown.buckets.length}</dd></div>
              <div className={reliableBuckets > 0 ? "is-ready" : ""}>
                <dt>Grupos comparáveis</dt><dd>{reliableBuckets}</dd>
              </div>
            </dl>
          </div>

          <div className="learning-chart-legend" aria-label="Legenda do funil">
            <span>Volume observado em cada etapa:</span>
            {FUNNEL_STAGES.map((stage) => (
              <span key={stage.key}><i className={`is-${stage.tone}`} />{stage.label}</span>
            ))}
          </div>

          <div className="learning-chart-heading" aria-hidden="true">
            <span>Grupo e tamanho da amostra</span>
            <span>Avanço real no funil</span>
            <span>Leitura segura</span>
          </div>

          <div className="learning-chart-rows">
            {activeBreakdown.buckets.map((bucket, index) => {
              const samplePercentage = progress(bucket.metrics.total, minSample);
              const relativeSample = progress(bucket.metrics.total, largestSample);
              return (
                <article
                  key={bucket.key}
                  className={`learning-chart-row ${
                    bucket.metrics.sufficientSample ? "has-signal" : "is-forming"
                  }`}
                >
                  <header className="learning-chart-identity">
                    <span
                      className="learning-chart-rank"
                      aria-label={`${index + 1}º maior volume da comparação`}
                      title={`${index + 1}º maior volume da comparação`}
                    >
                      #{index + 1}
                    </span>
                    <div>
                      <strong>{displayLabel(bucket.label)}</strong>
                      <span>{bucket.metrics.total} de {minSample} registros necessários</span>
                      <div
                        className="learning-volume-track"
                        role="meter"
                        aria-label={`Amostra de ${bucket.metrics.total} registros`}
                        aria-valuemin={0}
                        aria-valuemax={largestSample}
                        aria-valuenow={bucket.metrics.total}
                      >
                        <span style={{ width: `${relativeSample}%` }} />
                      </div>
                    </div>
                  </header>

                  <div className="learning-funnel-chart">
                    {FUNNEL_STAGES.map((stage) => {
                      const StageIcon = stage.icon;
                      const value = bucket.metrics[stage.key];
                      const stagePercentage = progress(value, bucket.metrics.total);
                      return (
                        <div key={stage.key} className={`learning-funnel-stage is-${stage.tone}`}>
                          <span><StageIcon size={12} aria-hidden="true" />{stage.label}</span>
                          <div
                            role="meter"
                            aria-label={`${stage.label}: ${value} de ${bucket.metrics.total}`}
                            aria-valuemin={0}
                            aria-valuemax={bucket.metrics.total}
                            aria-valuenow={value}
                          >
                            <span style={{ width: `${stagePercentage}%` }} />
                          </div>
                          <strong>{value}</strong>
                        </div>
                      );
                    })}
                  </div>

                  <aside className="learning-result-reading">
                    {bucket.metrics.sufficientSample ? (
                      <>
                        <span className="learning-signal-badge is-ready">
                          <CheckCircle2 size={12} /> Taxas confiáveis
                        </span>
                        <dl>
                          <div><dt>Resposta / contato</dt><dd>{formatRate(bucket.metrics.responseRate)}</dd></div>
                          <div><dt>Reunião / resposta</dt><dd>{formatRate(bucket.metrics.meetingRate)}</dd></div>
                          <div><dt>Fechamento / proposta</dt><dd>{formatRate(bucket.metrics.closeRate)}</dd></div>
                          <div><dt>Ticket ganho</dt><dd>{formatMoney(bucket.metrics.avgWonTicket)}</dd></div>
                        </dl>
                      </>
                    ) : (
                      <div className="learning-forming-message">
                        <span className="learning-signal-badge">
                          <AlertCircle size={12} /> Sinal em formação
                        </span>
                        <div className="learning-sample-ring" style={{ "--sample-progress": `${samplePercentage * 3.6}deg` } as CSSProperties}>
                          <LockKeyhole size={14} />
                        </div>
                        <p><strong>Faltam {bucket.metrics.samplesUntilSignal}</strong> registros para comparar taxas sem criar uma falsa precisão.</p>
                      </div>
                    )}
                  </aside>
                </article>
              );
            })}
          </div>

          {reliableBuckets === 0 ? (
            <div className="learning-no-signal-note">
              <LockKeyhole size={15} />
              <p><strong>Ainda não há um vencedor confiável neste recorte.</strong> Use as barras para acompanhar o volume do funil; a comparação de desempenho será liberada automaticamente.</p>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
