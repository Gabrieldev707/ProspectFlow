import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { Modal } from "./Modal.js";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "info";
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
  loading = false,
  onConfirm,
  onClose
}: ConfirmDialogProps) {
  const Icon = tone === "danger" ? ShieldAlert : tone === "info" ? Info : AlertTriangle;

  return (
    <Modal
      open={open}
      title={title}
      description={description}
      size="sm"
      onClose={loading ? () => undefined : onClose}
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
        <p>Revise esta ação antes de continuar. Alterações destrutivas não podem ser desfeitas.</p>
      </div>
    </Modal>
  );
}
