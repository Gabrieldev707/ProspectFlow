import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  Info,
  Sparkles,
  Wand2
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  RecommendedService,
  type InterpretedQuoteDTO,
  type PriceQuote
} from "@prospectflow/shared";
import { ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";

interface CatalogService {
  key: string;
  label: string;
  hoursMin: number | null;
  hoursMax: number | null;
  targetPrice: number | null;
  entryMinimum: number | null;
  alwaysManualReview: boolean;
}

interface ScopeOption {
  id: string;
  label: string;
  pctMin: number;
  pctMax: number;
  note?: string;
}

interface QuoteCatalog {
  services: CatalogService[];
  scopeOptions: ScopeOption[];
}

function money(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0
  });
}

function pct(value: number): string {
  const rounded = Math.round(value * 100);
  return `${rounded > 0 ? "+" : ""}${rounded}%`;
}

export function QuotePage() {
  const [service, setService] = useState("");
  const [scope, setScope] = useState<Record<string, boolean>>({});
  const [description, setDescription] = useState("");
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [interpreted, setInterpreted] = useState<InterpretedQuoteDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ["quote", "catalog"],
    queryFn: async () => (await api.get<QuoteCatalog>("/quote/catalog")).data
  });

  const calculate = useMutation({
    mutationFn: async () =>
      (await api.post<PriceQuote>("/quote", { service, scope })).data,
    onSuccess: (result) => {
      setQuote(result);
      setError(null);
    },
    onError: (mutationError) => setError(apiErrorMessage(mutationError))
  });

  const interpret = useMutation({
    mutationFn: async () =>
      (await api.post<InterpretedQuoteDTO>("/quote/interpret", { description })).data,
    onSuccess: (result) => {
      setInterpreted(result);
      setService(result.service);
      setScope(result.scope);
      setError(null);
    },
    onError: (mutationError) => setError(apiErrorMessage(mutationError))
  });

  if (catalogQuery.isLoading) {
    return <main className="page quote-page"><LoadingState label="Carregando catálogo..." /></main>;
  }
  if (catalogQuery.isError || !catalogQuery.data) {
    return (
      <main className="page quote-page">
        <ErrorState message={apiErrorMessage(catalogQuery.error)} onRetry={() => void catalogQuery.refetch()} />
      </main>
    );
  }

  const { services, scopeOptions } = catalogQuery.data;
  const selected = services.find((item) => item.key === service);

  return (
    <main className="page quote-page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Orçamento</span>
          <h1>Orçamento avulso</h1>
          <p>Precifica qualquer projeto — dentro ou fora dos segmentos que você prospecta.</p>
        </div>
        <div className="quote-note-pill">
          <Info size={15} />
          <span>O preço vem de serviço + escopo, nunca do ramo da empresa</span>
        </div>
      </div>

      {error ? <div className="alert-error" role="alert">{error}</div> : null}

      {/* Modo texto livre: a IA classifica o escopo, o motor calcula o preço. */}
      <section className="card quote-describe-card">
        <div className="card-header dashboard-card-heading">
          <div>
            <span className="eyebrow">Modo rápido</span>
            <h2>Descreva o projeto</h2>
          </div>
          <Wand2 size={18} />
        </div>
        <div className="card-body quote-describe-body">
          <textarea
            className="input quote-textarea"
            rows={3}
            placeholder="Ex.: quero um app pra estúdio de tatuagem, com painel de admin, login de 3 perfis, agendamento e pagamento online"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={description.trim().length < 10 || interpret.isPending}
            onClick={() => interpret.mutate()}
          >
            {interpret.isPending ? <span className="spinner spinner-sm spinner-light" /> : <Sparkles size={16} />}
            Interpretar escopo
          </button>

          {interpreted ? (
            <div className={`quote-interpretation ${interpreted.needsReview ? "is-review" : ""}`} role="status">
              <strong>{interpreted.serviceLabel}</strong>
              <p>{interpreted.interpretation}</p>
              {!interpreted.aiAvailable ? (
                <small>
                  IA indisponível — escopo identificado por palavras-chave. Confira e ajuste abaixo.
                </small>
              ) : null}
              {interpreted.needsReview ? (
                <small className="quote-review-flag">
                  <AlertTriangle size={13} /> Confira o escopo antes de aceitar.
                </small>
              ) : null}
            </div>
          ) : null}

          <p className="quote-ai-boundary">
            <Info size={13} /> A IA apenas <b>classifica o escopo</b>. O preço é calculado pelo
            motor determinístico com a sua tabela — ela nunca escolhe o número.
          </p>
        </div>
      </section>

      <section className="card quote-form-card">
        <div className="card-header dashboard-card-heading">
          <div>
            <span className="eyebrow">Manual</span>
            <h2>Serviço e escopo</h2>
          </div>
        </div>
        <div className="card-body">
          <div className="field">
            <label htmlFor="quote-service">Serviço</label>
            <select
              id="quote-service"
              className="select"
              value={service}
              onChange={(event) => setService(event.target.value)}
            >
              <option value="">Selecione...</option>
              {services.map((item) => (
                <option key={item.key} value={item.key}>{item.label}</option>
              ))}
            </select>
            {selected ? (
              <span className="field-hint">
                {selected.hoursMin !== null
                  ? `${selected.hoursMin}–${selected.hoursMax}h estimadas`
                  : `Entrada mínima ${money(selected.entryMinimum ?? 0)}`}
                {selected.alwaysManualReview ? " · sempre exige revisão manual" : ""}
              </span>
            ) : null}
          </div>

          <div className="quote-scope-grid">
            {scopeOptions.map((option) => (
              <label
                key={option.id}
                className={`quote-scope-item ${scope[option.id] ? "is-on" : ""}`}
                title={option.note}
              >
                <input
                  type="checkbox"
                  checked={Boolean(scope[option.id])}
                  onChange={(event) =>
                    setScope((current) => ({ ...current, [option.id]: event.target.checked }))
                  }
                />
                <span>
                  <strong>{option.label}</strong>
                  <small>
                    {option.pctMin === option.pctMax
                      ? pct(option.pctMin)
                      : `${pct(option.pctMin)} a ${pct(option.pctMax)}`}
                  </small>
                </span>
              </label>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={!service || calculate.isPending}
            onClick={() => calculate.mutate()}
          >
            {calculate.isPending ? <span className="spinner spinner-sm spinner-light" /> : <Calculator size={17} />}
            Calcular orçamento
          </button>
        </div>
      </section>

      {quote ? (
        <section className={`card quote-result-card ${quote.requiresManualReview ? "is-review" : ""}`}>
          <div className="card-header dashboard-card-heading">
            <div>
              <span className="eyebrow">Resultado</span>
              <h2>{quote.serviceLabel}</h2>
            </div>
            <span className={`badge ${quote.requiresManualReview ? "badge-yellow" : "badge-green"}`}>
              {quote.requiresManualReview ? "Revisão manual" : "Pode fechar"}
            </span>
          </div>

          <div className="quote-result-headline">
            <div>
              <span>Faixa recomendada</span>
              <strong>
                {money(quote.rangeMin)}
                {quote.rangeMax === null ? " — sem teto" : ` a ${money(quote.rangeMax)}`}
              </strong>
            </div>
            <div>
              <span>Sugerido</span>
              <strong className="quote-suggested">{money(quote.suggested)}</strong>
            </div>
          </div>

          <div className="quote-breakdown">
            <div className="quote-line">
              <span>Preço-base</span>
              <strong>{money(quote.basePrice)}</strong>
            </div>
            <div className="quote-line quote-floor">
              <span>Piso real <small>{quote.floorExplanation}</small></span>
              <strong>{money(quote.floor)}</strong>
            </div>

            {quote.adjustments.map((adjustment) => (
              <div key={adjustment.id} className="quote-line quote-adjustment">
                <span>{adjustment.label}{adjustment.note ? <small>{adjustment.note}</small> : null}</span>
                <strong>
                  {adjustment.pctMin === adjustment.pctMax
                    ? pct(adjustment.pctMin)
                    : `${pct(adjustment.pctMin)} a ${pct(adjustment.pctMax)}`}
                </strong>
              </div>
            ))}
          </div>

          {quote.requiresManualReview ? (
            <div className="quote-review-box">
              <AlertTriangle size={17} />
              <div>
                <strong>Não feche sozinho</strong>
                <ul>
                  {quote.manualReviewReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="quote-ok-box">
              <Check size={16} /> Escopo simples — pode fechar automaticamente.
            </div>
          )}

          {quote.exclusions.length > 0 ? (
            <p className="quote-exclusions">
              <b>Não incluso:</b> {quote.exclusions.join(" · ")}
            </p>
          ) : null}

          {/* A tela calculava a faixa e parava ali: para usar o número era
              preciso decorá-lo, sair, abrir Propostas, criar do zero e digitar
              de novo. O orçamento é o passo ANTES da proposta — a saída
              natural é essa. O serviço vai na URL quando o catálogo e o enum
              usam a mesma chave; nas variantes que só existem no catálogo
              (LANDING_PAGE_CUSTOM, INSTITUTIONAL_WEBSITE_5) o link vai sem ele
              e o editor abre no padrão, em vez de nascer inválido. */}
          <div className="quote-next-step">
            <div>
              <strong>Fechou o número?</strong>
              <span>Abra a proposta com este serviço já escolhido.</span>
            </div>
            <Link
              className="btn btn-primary"
              to={
                quote.service in RecommendedService
                  ? `/app/proposals/new?service=${quote.service}`
                  : "/app/proposals/new"
              }
            >
              Criar proposta <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      ) : null}
    </main>
  );
}
