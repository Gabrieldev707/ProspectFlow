import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  XCircle
} from "lucide-react";
import { useEffect, useState } from "react";
import type { HermesApprovalDTO } from "@prospectflow/shared";
import { useApproveAction, useRejectAction } from "../hooks/use-hermes.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatCurrencyRange } from "../lib/labels.js";
import { hermesContactHref } from "../services/hermes-api.js";
import { Modal } from "./Modal.js";

const REJECTION_REASONS = [
  "Tom muito informal",
  "Empresa desqualificada",
  "Serviço incorreto"
] as const;

const CHANNEL_LABELS = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  EMAIL: "E-mail",
  PHONE: "Telefone"
} as const;

interface HermesApprovalDrawerProps {
  approval: HermesApprovalDTO | null;
  onClose(): void;
}

export function HermesApprovalDrawer({ approval, onClose }: HermesApprovalDrawerProps) {
  const [message, setMessage] = useState(approval?.decision.messageDraft ?? "");
  const [rejectionReason, setRejectionReason] = useState(REJECTION_REASONS[0]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const approveAction = useApproveAction();
  const rejectAction = useRejectAction();

  useEffect(() => {
    setMessage(approval?.decision.messageDraft ?? "");
    setRejectionReason(REJECTION_REASONS[0]);
    setFeedback(null);
  }, [approval?.id, approval?.decision.messageDraft]);

  const approveAndOpen = async () => {
    if (!approval || !message.trim()) return;
    setFeedback(null);
    try {
      await approveAction.mutateAsync({
        approvalId: approval.id,
        input: { editedMessage: message.trim() }
      });

      try {
        await navigator.clipboard.writeText(message.trim());
      } catch {
        // Clipboard may be unavailable; approval and channel opening still proceed.
      }
      const href = hermesContactHref(approval, message.trim());
      if (!href) {
        setFeedback("Ação aprovada, mas o canal não possui um endereço confirmado.");
        return;
      }
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
      onClose();
    } catch (error) {
      setFeedback(apiErrorMessage(error));
    }
  };

  const reject = async () => {
    if (!approval) return;
    setFeedback(null);
    try {
      await rejectAction.mutateAsync({
        approvalId: approval.id,
        input: { rejectionReason }
      });
      onClose();
    } catch (error) {
      setFeedback(apiErrorMessage(error));
    }
  };

  const price = approval?.decision.suggestedPriceRange;
  const channel = approval ? CHANNEL_LABELS[approval.decision.recommendedChannel] : "canal";
  const busy = approveAction.isPending || rejectAction.isPending;

  return (
    <Modal
      open={Boolean(approval)}
      size="drawer"
      title={approval ? `Contato com ${approval.company.name}` : "Aprovação Hermes"}
      description="Revise a recomendação. Nenhuma ação externa acontece antes da sua aprovação."
      eyebrow="Revisão humana obrigatória"
      icon={<Bot size={19} />}
      closeDisabled={busy}
      onClose={onClose}
    >
      {approval ? (
        <div className="hermes-drawer-content">
          <section className="hermes-decision-banner">
            <span><Bot size={21} /></span>
            <div>
              <strong>Hermes recomenda {approval.decision.recommendedAction === "FOLLOW_UP" ? "retomar o contato" : "iniciar o contato"}</strong>
              <p>{approval.decision.approach.mainArgument}</p>
            </div>
            <span className={`hermes-priority hermes-priority-${approval.decision.priority.toLowerCase()}`}>
              {approval.decision.priority}
            </span>
          </section>

          <div className="hermes-decision-facts">
            <div><span>Canal sugerido</span><strong><MessageCircle size={15} /> {channel}</strong></div>
            <div><span>Serviço</span><strong>{approval.decision.recommendedService.replaceAll("_", " ")}</strong></div>
            <div><span>Faixa sugerida</span><strong>{price ? formatCurrencyRange(price.min, price.max) : "Sob diagnóstico"}</strong></div>
            <div><span>Confiança de preço</span><strong>{price?.confidence ?? "LOW"}</strong></div>
          </div>

          {price?.assumptions.length ? (
            <details className="hermes-price-assumptions">
              <summary><ShieldCheck size={16} /> Premissas da faixa de preço <ChevronRight size={15} /></summary>
              <ul>{price.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}</ul>
            </details>
          ) : null}

          <section className="hermes-draft-editor">
            <div className="hermes-draft-heading">
              <div><Sparkles size={17} /><div><h3>Rascunho de abordagem</h3><p>Edite livremente antes de aprovar.</p></div></div>
              <span>{message.length}/700</span>
            </div>
            <textarea
              className="textarea"
              value={message}
              maxLength={700}
              rows={7}
              aria-label="Rascunho de abordagem"
              onChange={(event) => setMessage(event.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm hermes-copy-button"
              onClick={() => void navigator.clipboard.writeText(message).catch(() => {
                setFeedback("Não foi possível copiar automaticamente. Selecione o texto para copiar.");
              })}
            >
              <Copy size={14} /> Copiar rascunho
            </button>
          </section>

          {approval.decision.risks.length > 0 ? (
            <section className="hermes-risk-box">
              <AlertCircle size={17} />
              <div><strong>Pontos de atenção</strong><ul>{approval.decision.risks.map((risk) => <li key={risk}>{risk}</li>)}</ul></div>
            </section>
          ) : null}

          {feedback ? <div className="alert-error hermes-feedback" role="alert">{feedback}</div> : null}

          <div className="hermes-approval-actions">
            <button
              type="button"
              className="btn btn-primary btn-lg hermes-approve-button"
              disabled={!message.trim() || approveAction.isPending || rejectAction.isPending}
              onClick={() => void approveAndOpen()}
            >
              {approveAction.isPending ? <span className="spinner spinner-sm spinner-light" /> : <CheckCircle2 size={17} />}
              Aprovar & Abrir {channel} <ExternalLink size={15} />
            </button>
            <div className="hermes-reject-row">
              <select
                className="select"
                aria-label="Motivo da rejeição"
                value={rejectionReason}
                onChange={(event) => setRejectionReason(event.target.value as typeof rejectionReason)}
              >
                {REJECTION_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
              </select>
              <button
                type="button"
                className="btn btn-danger"
                disabled={approveAction.isPending || rejectAction.isPending}
                onClick={() => void reject()}
              >
                {rejectAction.isPending ? <span className="spinner spinner-sm" /> : <XCircle size={16} />} Rejeitar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
