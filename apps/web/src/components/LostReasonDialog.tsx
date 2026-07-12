import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import {
  LOST_REASON_OPTIONS,
  lostReasonFormSchema,
  type LostReasonFormData
} from "../lib/crm-forms.js";
import { Modal } from "./Modal.js";

interface LostReasonDialogProps {
  open: boolean;
  companyName: string;
  loading: boolean;
  error: string | null;
  onSubmit(data: LostReasonFormData): void;
  onClose(): void;
}

export function LostReasonDialog({
  open,
  companyName,
  loading,
  error,
  onSubmit,
  onClose
}: LostReasonDialogProps) {
  const form = useForm<LostReasonFormData>({
    resolver: zodResolver(lostReasonFormSchema),
    defaultValues: { lossReason: "", note: "", confirmed: false }
  });

  useEffect(() => {
    if (open) form.reset({ lossReason: "", note: "", confirmed: false });
  }, [form, open]);

  return (
    <Modal open={open} title="Marcar oportunidade como perdida" description={companyName} onClose={loading ? () => undefined : onClose} footer={<><button type="button" className="btn" onClick={onClose} disabled={loading}>Cancelar</button><button type="submit" form="lost-reason-form" className="btn btn-danger btn-danger-solid" disabled={loading}>{loading ? "Salvando..." : "Confirmar perda"}</button></>}>
      <form id="lost-reason-form" className="section-stack" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <div className="alert-error" role="alert">{error}</div> : null}
        <div className="field"><label htmlFor="lost-reason">Motivo da perda</label><select id="lost-reason" className="select" data-autofocus {...form.register("lossReason")}><option value="">Selecione</option>{LOST_REASON_OPTIONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}</select>{form.formState.errors.lossReason ? <span className="field-error">{form.formState.errors.lossReason.message}</span> : null}</div>
        <div className="field"><label htmlFor="lost-note">Observação</label><textarea id="lost-note" className="textarea" rows={3} {...form.register("note")} /></div>
        <label className="checkbox-row"><input type="checkbox" {...form.register("confirmed")} /> Confirmo que esta oportunidade deve ser marcada como perdida.</label>
        {form.formState.errors.confirmed ? <span className="field-error">{form.formState.errors.confirmed.message}</span> : null}
      </form>
    </Modal>
  );
}
