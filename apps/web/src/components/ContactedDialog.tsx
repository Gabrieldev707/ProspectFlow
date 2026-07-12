import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import {
  CONTACT_CHANNELS,
  contactedFormSchema,
  type ContactedFormData
} from "../lib/crm-forms.js";
import { Modal } from "./Modal.js";

interface ContactedDialogProps {
  open: boolean;
  companyName: string;
  loading: boolean;
  error: string | null;
  onSubmit(data: ContactedFormData): void;
  onClose(): void;
}

const CHANNEL_LABELS: Record<(typeof CONTACT_CHANNELS)[number], string> = {
  WHATSAPP: "WhatsApp",
  PHONE: "Telefone",
  INSTAGRAM: "Instagram",
  EMAIL: "Email",
  OTHER: "Outro"
};

export function ContactedDialog({ open, companyName, loading, error, onSubmit, onClose }: ContactedDialogProps) {
  const form = useForm<ContactedFormData>({
    resolver: zodResolver(contactedFormSchema),
    defaultValues: { channel: "WHATSAPP", note: "", nextFollowUpAt: "" }
  });
  useEffect(() => {
    if (open) form.reset({ channel: "WHATSAPP", note: "", nextFollowUpAt: "" });
  }, [form, open]);

  return (
    <Modal open={open} title="Registrar contato" description={companyName} onClose={loading ? () => undefined : onClose} footer={<><button type="button" className="btn" onClick={onClose} disabled={loading}>Cancelar</button><button type="submit" form="contacted-form" className="btn btn-primary" disabled={loading}>{loading ? "Salvando..." : "Confirmar contato"}</button></>}>
      <form id="contacted-form" className="section-stack" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <div className="alert-error" role="alert">{error}</div> : null}
        <div className="field"><label htmlFor="contact-channel">Canal</label><select id="contact-channel" className="select" data-autofocus {...form.register("channel")}>{CONTACT_CHANNELS.map((channel) => <option key={channel} value={channel}>{CHANNEL_LABELS[channel]}</option>)}</select></div>
        <div className="field"><label htmlFor="contact-note">Observação</label><textarea id="contact-note" className="textarea" rows={3} {...form.register("note")} /></div>
        <div className="field"><label htmlFor="contact-follow-up">Próximo follow-up</label><input id="contact-follow-up" className="input" type="datetime-local" {...form.register("nextFollowUpAt")} /></div>
      </form>
    </Modal>
  );
}
