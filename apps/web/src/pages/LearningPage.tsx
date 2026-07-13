import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  MessageCircle,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp
} from "lucide-react";
import { Link } from "react-router-dom";
import type { LearningInsights } from "@prospectflow/shared";
import { LearningBreakdownExplorer } from "../components/LearningBreakdownExplorer.js";
import { ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import "../styles/learning.css";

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

export function LearningPage() {
  const query = useQuery({
    queryKey: ["insights", "learning"],
    queryFn: async () => (await api.get<LearningInsights>("/insights/learning")).data
  });

  if (query.isLoading) {
    return (
      <main className="page learning-page">
        <LoadingState label="Organizando seus resultados comerciais..." />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="page learning-page">
        <ErrorState message={apiErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      </main>
    );
  }

  const { overall, breakdowns, topLostReasons, minSample } = query.data;
  const observed = Math.max(0, minSample - overall.samplesUntilSignal);
  const signalProgress = Math.min(
    100,
    Math.round((observed / Math.max(minSample, 1)) * 100)
  );
  const reliableSlices = breakdowns.reduce(
    (total, breakdown) =>
      total + breakdown.buckets.filter((bucket) => bucket.metrics.sufficientSample).length,
    0
  );
  const withoutContact = Math.max(0, overall.total - overall.contacted);
  const withoutOutcome = Math.max(0, overall.contacted - overall.won - overall.lost);

  return (
    <main className="page learning-page">
      <div className="page-header page-header-featured learning-header">
        <div>
          <span className="eyebrow">Inteligência baseada no seu histórico</span>
          <h1>Aprendizado comercial</h1>
          <p>Entenda quais segmentos, canais e serviços avançam de verdade — sem transformar pouca amostra em certeza.</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw size={15} className={query.isFetching ? "spin-icon" : ""} />
          Atualizar análise
        </button>
      </div>

      <section className={`learning-signal-hero ${overall.sufficientSample ? "is-ready" : ""}`}>
        <div className="learning-progress-orbit" style={{ "--learning-progress": `${signalProgress * 3.6}deg` } as React.CSSProperties}>
          <div>
            <strong>{signalProgress}%</strong>
            <span>da amostra</span>
          </div>
        </div>
        <div className="learning-signal-copy">
          <span className="eyebrow">Status do aprendizado</span>
          <h2>{overall.sufficientSample ? "A base já produz sinais comparáveis" : "Seu primeiro sinal confiável está em formação"}</h2>
          <p>
            {overall.sufficientSample
              ? `Já existem ${reliableSlices} fatias com volume suficiente para orientar suas próximas decisões.`
              : `${observed} de ${minSample} resultados foram registrados. Faltam ${overall.samplesUntilSignal} para liberar as primeiras taxas sem precisão falsa.`}
          </p>
          <div className="learning-progress-line" aria-label={`${signalProgress}% da amostra mínima`}>
            <span style={{ width: `${signalProgress}%` }} />
          </div>
        </div>
        <div className="learning-signal-action">
          <Brain size={20} />
          <strong>Como alimentar o aprendizado</strong>
          <p>Registre contato, resposta, reunião e desfecho no CRM sempre que acontecerem.</p>
          <Link to="/app/crm">Atualizar etapas no CRM <ArrowRight size={14} /></Link>
        </div>
      </section>

      <section className="learning-kpi-grid" aria-label="Resumo dos resultados comerciais">
        <article>
          <span className="metric-icon metric-icon-blue"><Target size={17} /></span>
          <div><span>Contatadas</span><strong>{overall.contacted}</strong><small>{overall.total} oportunidades observadas</small></div>
        </article>
        <article>
          <span className="metric-icon metric-icon-violet"><MessageCircle size={17} /></span>
          <div><span>Taxa de resposta</span><strong>{formatRate(overall.responseRate)}</strong><small>{overall.replied} respostas registradas</small></div>
        </article>
        <article>
          <span className="metric-icon metric-icon-green"><Award size={17} /></span>
          <div><span>Taxa de fechamento</span><strong>{formatRate(overall.closeRate)}</strong><small>{overall.won} ganhos · {overall.lost} perdidos</small></div>
        </article>
        <article>
          <span className="metric-icon metric-icon-yellow"><TrendingUp size={17} /></span>
          <div><span>Ticket médio ganho</span><strong>{formatMoney(overall.avgWonTicket)}</strong><small>Somente propostas aceitas</small></div>
        </article>
      </section>

      <div className="learning-diagnostic-grid">
        <section className="learning-quality-card">
          <div className="learning-card-heading">
            <span className="learning-heading-icon"><ClipboardCheck size={18} /></span>
            <div><span className="eyebrow">Qualidade dos registros</span><h2>O que ainda precisa de contexto</h2></div>
          </div>
          <div className="learning-quality-list">
            <div className={withoutContact === 0 ? "is-complete" : ""}>
              <span>{withoutContact === 0 ? <CheckCircle2 size={15} /> : withoutContact}</span>
              <div><strong>Sem contato registrado</strong><small>Movimente a etapa quando a abordagem acontecer.</small></div>
            </div>
            <div className={withoutOutcome === 0 ? "is-complete" : ""}>
              <span>{withoutOutcome === 0 ? <CheckCircle2 size={15} /> : withoutOutcome}</span>
              <div><strong>Sem desfecho comercial</strong><small>Ganhos e perdas calibram as comparações finais.</small></div>
            </div>
            <div className={reliableSlices > 0 ? "is-complete" : ""}>
              <span>{reliableSlices > 0 ? <CheckCircle2 size={15} /> : 0}</span>
              <div><strong>Fatias com sinal confiável</strong><small>Segmentos e canais precisam de volume próprio.</small></div>
            </div>
          </div>
        </section>

        <section className="learning-loss-card">
          <div className="learning-card-heading">
            <span className="learning-heading-icon is-loss"><TrendingDown size={18} /></span>
            <div><span className="eyebrow">Diagnóstico de perdas</span><h2>Motivos mais registrados</h2></div>
          </div>
          {topLostReasons.length > 0 ? (
            <div className="learning-loss-list">
              {topLostReasons.map((item, index) => {
                const maxCount = topLostReasons[0]?.count ?? 1;
                return (
                  <div key={item.reason}>
                    <span className="learning-loss-rank">{index + 1}</span>
                    <div><strong>{item.reason}</strong><span><i style={{ width: `${Math.max(8, (item.count / maxCount) * 100)}%` }} /></span></div>
                    <b>{item.count}</b>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="learning-loss-empty"><CheckCircle2 size={17} /><span>Nenhum motivo de perda registrado ainda.</span></div>
          )}
        </section>
      </div>

      <LearningBreakdownExplorer breakdowns={breakdowns} minSample={minSample} />
    </main>
  );
}
