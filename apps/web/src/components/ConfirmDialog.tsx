import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { Modal } from "./Modal.js";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "info";
  consequence?: string;
  loading?: boolean;
  onConfirm(): void;
  onClose(): void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "warning",
  consequence,
  loading = false,
  onConfirm,
  onClose
}: ConfirmDialogProps) {
  const Icon = tone === "danger" ? ShieldAlert : tone === "info" ? Info : AlertTriangle;
  const heading =
    tone === "danger"
      ? "Confirme o impacto desta ação"
      : tone === "info"
        ? "Confirme para continuar"
        : "Revise antes de continuar";

  return (
    <Modal
      open={open}
      title={title}
      description="Confirmação necessária"
      eyebrow={tone === "danger" ? "Ação sensível" : "Revisão"}
      icon={<Icon size={19} />}
      size="sm"
      closeDisabled={loading}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" data-autofocus onClick={onClose} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === "danger" ? "btn btn-danger btn-danger-solid" : "btn btn-primary"}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? <span className="spinner spinner-sm" /> : null}
            {loading ? "Processando..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className={`confirm-dialog-message confirm-${tone}`}>
        <span><Icon size={21} /></span>
        <div>
          <strong>{heading}</strong>
          <p>{description}</p>
          {consequence ? <small>{consequence}</small> : null}
        </div>
      </div>
    </Modal>
  );
}
