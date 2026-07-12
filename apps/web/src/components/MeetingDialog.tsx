import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { meetingFormSchema, type MeetingFormData } from "../lib/crm-forms.js";
import { Modal } from "./Modal.js";

interface MeetingDialogProps {
  open: boolean;
  companyName: string;
  loading: boolean;
  error: string | null;
  onSubmit(data: MeetingFormData): void;
  onClose(): void;
}

export function MeetingDialog({ open, companyName, loading, error, onSubmit, onClose }: MeetingDialogProps) {
  const form = useForm<MeetingFormData>({
    resolver: zodResolver(meetingFormSchema),
    defaultValues: { date: "", time: "", locationOrLink: "", note: "" }
  });
  useEffect(() => {
    if (open) form.reset({ date: "", time: "", locationOrLink: "", note: "" });
  }, [form, open]);

  return (
    <Modal open={open} title="Registrar reunião" description={companyName} onClose={loading ? () => undefined : onClose} footer={<><button type="button" className="btn" onClick={onClose} disabled={loading}>Cancelar</button><button type="submit" form="meeting-form" className="btn btn-primary" disabled={loading}>{loading ? "Salvando..." : "Confirmar reunião"}</button></>}>
      <form id="meeting-form" className="section-stack" onSubmit={form.handleSubmit(onSubmit)}>
        {error ? <div className="alert-error" role="alert">{error}</div> : null}
        <div className="form-grid"><div className="field"><label htmlFor="meeting-date">Data</label><input id="meeting-date" className="input" type="date" data-autofocus {...form.register("date")} />{form.formState.errors.date ? <span className="field-error">{form.formState.errors.date.message}</span> : null}</div><div className="field"><label htmlFor="meeting-time">Horário</label><input id="meeting-time" className="input" type="time" {...form.register("time")} />{form.formState.errors.time ? <span className="field-error">{form.formState.errors.time.message}</span> : null}</div></div>
        <div className="field"><label htmlFor="meeting-location">Local ou link</label><input id="meeting-location" className="input" {...form.register("locationOrLink")} /></div>
        <div className="field"><label htmlFor="meeting-note">Observação</label><textarea id="meeting-note" className="textarea" rows={3} {...form.register("note")} /></div>
      </form>
    </Modal>
  );
}
