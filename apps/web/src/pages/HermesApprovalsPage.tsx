import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock3,
  MessageCircle,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import type { HermesApprovalDTO } from "@prospectflow/shared";
import { HermesApprovalDrawer } from "../components/HermesApprovalDrawer.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { useHermesApprovals } from "../hooks/use-hermes.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatCurrencyRange, formatDateTime } from "../lib/labels.js";

const PRIORITY_LABELS = { LOW: "Baixa", MEDIUM: "Média", HIGH: "Alta", URGENT: "Urgente" } as const;
const CHANNEL_LABELS = { WHATSAPP: "WhatsApp", INSTAGRAM: "Instagram", EMAIL: "E-mail", PHONE: "Telefone" } as const;

export function HermesApprovalsPage() {
  const approvalsQuery = useHermesApprovals();
  const [selected, setSelected] = useState<HermesApprovalDTO | null>(null);
  const closeDrawer = useCallback(() => setSelected(null), []);
  const approvals = approvalsQuery.data ?? [];
  const urgent = approvals.filter((approval) => approval.decision.priority === "URGENT" || approval.decision.priority === "HIGH").length;
  const whatsapp = approvals.filter((approval) => approval.decision.recommendedChannel === "WHATSAPP").length;

  return (
    <main className="page page-wide hermes-page">
      <header className="hermes-hero">
        <div className="hermes-hero-copy">
          <span className="hermes-hero-icon"><Bot size={26} /></span>
          <div><span className="eyebrow">Agente assistivo · Human-in-the-Loop</span><h1>Hermes — Contatos Pendentes</h1><p>O Hermes prioriza e prepara. Você revisa, aprova e mantém o controle de cada contato.</p></div>
        </div>
        <div className="hermes-hero-panel">
          <span className="hermes-hero-panel-icon"><ShieldCheck size={22} /></span>
          <strong>Controle humano garantido</strong>
          <p>Nenhuma mensagem sai sem a sua aprovação explícita.</p>
          <div className="hermes-safety-pill"><CheckCircle2 size={14} /> Zero envio automático</div>
        </div>
      </header>

      <section className="hermes-metrics" aria-label="Resumo das aprovações Hermes">
        <article><span className="hermes-metric-icon hermes-metric-blue"><Clock3 size={18} /></span><div><strong>{approvals.length}</strong><span>Aguardando sua revisão</span></div></article>
        <article><span className="hermes-metric-icon hermes-metric-red"><Sparkles size={18} /></span><div><strong>{urgent}</strong><span>Prioridade alta ou urgente</span></div></article>
        <article><span className="hermes-metric-icon hermes-metric-green"><MessageCircle size={18} /></span><div><strong>{whatsapp}</strong><span>Recomendados para WhatsApp</span></div></article>
        <article><span className="hermes-metric-icon hermes-metric-violet"><CheckCircle2 size={18} /></span><div><strong>100%</strong><span>Com aprovação humana</span></div></article>
      </section>

      <section className="hermes-queue" aria-labelledby="hermes-queue-title">
        <div className="hermes-section-heading">
          <div><h2 id="hermes-queue-title">Fila de decisões</h2><p>Ordenada por risco e tempo de espera.</p></div>
          {approvalsQuery.isFetching && !approvalsQuery.isLoading ? <span className="sync-label"><span className="spinner spinner-sm" /> Atualizando</span> : null}
        </div>

        {approvalsQuery.isLoading ? (
          <div className="card"><LoadingState label="Consultando decisões do Hermes..." /></div>
        ) : approvalsQuery.isError ? (
          <div className="card"><ErrorState message={apiErrorMessage(approvalsQuery.error)} onRetry={() => void approvalsQuery.refetch()} /></div>
        ) : approvals.length === 0 ? (
          <div className="card"><EmptyState title="Nenhum contato aguardando aprovação" description="Analise uma oportunidade para o Hermes preparar a próxima abordagem." /></div>
        ) : (
          <div className="hermes-approval-grid">
            {approvals.map((approval) => {
              const price = approval.decision.suggestedPriceRange;
              return (
                <article key={approval.id} className="hermes-approval-card">
                  <div className="hermes-card-topline">
                    <span className={`hermes-priority hermes-priority-${approval.decision.priority.toLowerCase()}`}>{PRIORITY_LABELS[approval.decision.priority]}</span>
                    <span className="hermes-card-time"><Clock3 size={13} /> {formatDateTime(approval.createdAt)}</span>
                  </div>
                  {/* O card decidia canal, serviço e preço da empresa sem
                      oferecer nenhum caminho até ela. Antes de aprovar uma
                      abordagem o operador quer conferir a ficha — endereço,
                      contatos, histórico — e isso exigia sair e buscar pelo
                      nome em Empresas. */}
                  <div className="hermes-company-heading">
                    <span>{approval.company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}</span>
                    <div>
                      <h3>
                        <Link to={`/app/companies/${approval.companyId}`} className="hermes-company-link">
                          {approval.company.name} <ArrowUpRight size={14} />
                        </Link>
                      </h3>
                      <p>{approval.summary}</p>
                    </div>
                  </div>
                  <div className="hermes-card-recommendation"><Bot size={17} /><p>{approval.decision.approach.mainArgument}</p></div>
                  <div className="hermes-card-facts">
                    <div>
                      <span>Canal</span>
                      <strong
                        title={
                          approval.decision.channelConfidence === "INFERRED"
                            ? "Celular — WhatsApp não confirmado por nenhuma fonte"
                            : undefined
                        }
                      >
                        {CHANNEL_LABELS[approval.decision.recommendedChannel]}
                        {approval.decision.channelConfidence === "INFERRED" ? " ?" : ""}
                      </strong>
                    </div>
                    <div><span>Serviço</span><strong>{approval.decision.recommendedService.replaceAll("_", " ")}</strong></div>
                    <div><span>Faixa</span><strong>{price ? formatCurrencyRange(price.min, price.max) : "A definir"}</strong></div>
                  </div>
                  <p className="hermes-draft-preview">“{approval.decision.messageDraft}”</p>
                  <button type="button" className="btn btn-primary hermes-review-button" onClick={() => setSelected(approval)}>Revisar abordagem <ArrowRight size={16} /></button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <HermesApprovalDrawer approval={selected} onClose={closeDrawer} />
    </main>
  );
}
