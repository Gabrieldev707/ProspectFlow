import { useEffect, useState } from "react";
import {
  OPPORTUNITY_STATUS_LABELS,
  OpportunityStatus,
  type CreateActivityInput,
  type OpportunityDTO,
  type OpportunityTransitionOptionDTO,
  type TransitionOpportunityInput
} from "@prospectflow/shared";
import { useOpportunityTransitions, useUpdateOpportunityStatus } from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import {
  statusTransitionFormSchema,
  type ContactedFormData,
  type LostReasonFormData,
  type MeetingFormData
} from "../lib/crm-forms.js";
import {
  buildContactedTransition,
  buildLostTransition,
  buildMeetingTransition
} from "../lib/crm-status-activities.js";
import { ContactedDialog } from "./ContactedDialog.js";
import { LostReasonDialog } from "./LostReasonDialog.js";
import { MeetingDialog } from "./MeetingDialog.js";
import { Modal } from "./Modal.js";

interface StatusTransitionDialogProps {
  open: boolean;
  opportunity: OpportunityDTO | null;
  onClose(): void;
  onCompleted?(opportunity: OpportunityDTO): void;
}

type ActivityDraft = Omit<CreateActivityInput, "opportunityId">;

export function StatusTransitionDialog({
  open,
  opportunity,
  onClose,
  onCompleted
}: StatusTransitionDialogProps) {
  const [selected, setSelected] = useState<OpportunityTransitionOptionDTO | null>(null);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const transitionsQuery = useOpportunityTransitions(opportunity?.id ?? "", open);
  const mutation = useUpdateOpportunityStatus();
  const resetMutation = mutation.reset;

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setNote("");
      setConfirmed(false);
      setFormError(null);
      resetMutation();
    }
  }, [open, resetMutation]);

  if (!opportunity) return null;

  const finishClose = () => {
    setSelected(null);
    setFormError(null);
    onClose();
  };

  const close = () => {
    if (!mutation.isPending) finishClose();
  };

  const submit = (input: TransitionOpportunityInput, activities: ActivityDraft[] = []) => {
    setFormError(null);
    mutation.mutate(
      {
        opportunityId: opportunity.id,
        companyId: opportunity.companyId,
        input,
        activities
      },
      {
        onSuccess: (updated) => {
          onCompleted?.(updated);
          finishClose();
        },
        onError: (error) => setFormError(apiErrorMessage(error))
      }
    );
  };

  const submitGeneric = () => {
    if (!selected) return;
    const parsed = statusTransitionFormSchema.safeParse({
      to: selected.status,
      requiresConfirmation: selected.requiresConfirmation,
      confirmed,
      note
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Revise os dados informados");
      return;
    }
    submit({
      to: selected.status,
      confirmed: selected.requiresConfirmation ? confirmed : false,
      note: note.trim() || null
    });
  };

  const submitContacted = (data: ContactedFormData) => {
    const plan = buildContactedTransition(data);
    submit(plan.input, plan.activities);
  };

  const submitMeeting = (data: MeetingFormData) => {
    const plan = buildMeetingTransition(data);
    submit(plan.input, plan.activities);
  };

  const submitLost = (data: LostReasonFormData) => {
    const plan = buildLostTransition(data);
    submit(plan.input, plan.activities);
  };

  const specializedClose = () => {
    if (!mutation.isPending) {
      setSelected(null);
      setFormError(null);
    }
  };

  if (selected?.status === OpportunityStatus.LOST) {
    return <LostReasonDialog open={open} companyName={opportunity.company.name} loading={mutation.isPending} error={formError} onSubmit={submitLost} onClose={specializedClose} />;
  }
  if (selected?.status === OpportunityStatus.CONTACTED) {
    return <ContactedDialog open={open} companyName={opportunity.company.name} loading={mutation.isPending} error={formError} onSubmit={submitContacted} onClose={specializedClose} />;
  }
  if (selected?.status === OpportunityStatus.MEETING) {
    return <MeetingDialog open={open} companyName={opportunity.company.name} loading={mutation.isPending} error={formError} onSubmit={submitMeeting} onClose={specializedClose} />;
  }

  const choosing = selected === null;
  return (
    <Modal
      open={open}
      title={choosing ? "Mover oportunidade" : `Mover para ${selected.label}`}
      description={`${opportunity.company.name} · status atual: ${OPPORTUNITY_STATUS_LABELS[opportunity.status]}`}
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={choosing ? close : specializedClose} disabled={mutation.isPending}>{choosing ? "Cancelar" : "Voltar"}</button>
          {!choosing ? <button type="button" className="btn btn-primary" onClick={submitGeneric} disabled={mutation.isPending}>{mutation.isPending ? "Salvando..." : "Confirmar mudança"}</button> : null}
        </>
      }
    >
      {transitionsQuery.isLoading ? <div className="loading-state"><span className="spinner spinner-sm" /> Consultando transições...</div> : null}
      {transitionsQuery.isError ? <div className="alert-error" role="alert">{apiErrorMessage(transitionsQuery.error)}</div> : null}
      {formError ? <div className="alert-error" role="alert">{formError}</div> : null}
      {choosing && transitionsQuery.data ? (
        transitionsQuery.data.length > 0 ? (
          <div className="transition-option-list">
            {transitionsQuery.data.map((option) => <button key={option.status} type="button" className="transition-option" onClick={() => setSelected(option)}><span>{option.label}</span>{option.requiresConfirmation ? <small>Exige confirmação</small> : null}</button>)}
          </div>
        ) : <p className="muted">Não há próximas transições disponíveis.</p>
      ) : null}
      {!choosing ? (
        <div className="section-stack">
          <div className="field"><label htmlFor="transition-note">Observação</label><textarea id="transition-note" className="textarea" rows={3} value={note} onChange={(event) => setNote(event.target.value)} /></div>
          {selected.requiresConfirmation ? <label className="checkbox-row"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Confirmo esta mudança crítica.</label> : null}
        </div>
      ) : null}
    </Modal>
  );
}
