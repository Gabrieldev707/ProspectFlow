import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  MessageCircle
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  OPPORTUNITY_STATUS_LABELS,
  OpportunityStatus,
  type CreateActivityInput,
  type OpportunityDTO,
  type OpportunityStatus as OpportunityStatusValue,
  type OpportunityTransitionOptionDTO,
  type TransitionOpportunityInput
} from "@prospectflow/shared";
import {
  useOpportunityTransitions,
  useUpdateOpportunityStatus
} from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import {
  CONTACT_CHANNELS,
  LOST_REASON_OPTIONS,
  contactedFormSchema,
  lostReasonFormSchema,
  meetingFormSchema,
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
import { Modal } from "./Modal.js";

interface StatusTransitionDialogProps {
  open: boolean;
  opportunity: OpportunityDTO | null;
  onClose(): void;
  onCompleted?(opportunity: OpportunityDTO): void;
}

type ActivityDraft = Omit<CreateActivityInput, "opportunityId">;

const CHANNEL_LABELS: Record<(typeof CONTACT_CHANNELS)[number], string> = {
  WHATSAPP: "WhatsApp",
  PHONE: "Telefone",
  INSTAGRAM: "Instagram",
  EMAIL: "E-mail",
  OTHER: "Outro"
};

const TRANSITION_DESCRIPTIONS: Record<OpportunityStatusValue, string> = {
  NEW: "Retorna a oportunidade para a triagem inicial.",
  REVIEWED: "Confirma que os dados e o potencial comercial foram revisados.",
  CONTACT_READY: "Indica que a oportunidade está pronta para receber uma abordagem.",
  CONTACTED: "Registra o canal usado e, se necessário, agenda o próximo follow-up.",
  REPLIED: "Marca que a empresa respondeu ao primeiro contato.",
  MEETING: "Registra a data, o horário e o local da reunião comercial.",
  PROPOSAL: "Indica que uma proposta comercial foi apresentada.",
  WON: "Conclui a oportunidade como negócio ganho.",
  LOST: "Encerra a oportunidade e registra o motivo da perda.",
  ARCHIVED: "Retira a oportunidade do fluxo comercial ativo."
};

function transitionActionLabel(status: OpportunityStatusValue): string {
  if (status === OpportunityStatus.CONTACTED) return "Registrar contato";
  if (status === OpportunityStatus.MEETING) return "Agendar reunião";
  if (status === OpportunityStatus.LOST) return "Confirmar perda";
  if (status === OpportunityStatus.WON) return "Confirmar ganho";
  if (status === OpportunityStatus.ARCHIVED) return "Arquivar oportunidade";
  return "Mover oportunidade";
}

export function StatusTransitionDialog({
  open,
  opportunity,
  onClose,
  onCompleted
}: StatusTransitionDialogProps) {
  const [selected, setSelected] = useState<OpportunityTransitionOptionDTO | null>(null);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [contactChannel, setContactChannel] =
    useState<ContactedFormData["channel"]>("WHATSAPP");
  const [contactNote, setContactNote] = useState("");
  const [nextFollowUpAt, setNextFollowUpAt] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingTime, setMeetingTime] = useState("");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingNote, setMeetingNote] = useState("");
  const [lossReason, setLossReason] = useState("");
  const [lossNote, setLossNote] = useState("");
  const [lossConfirmed, setLossConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const transitionsQuery = useOpportunityTransitions(opportunity?.id ?? "", open);
  const mutation = useUpdateOpportunityStatus();
  const resetMutation = mutation.reset;

  useEffect(() => {
    setSelected(null);
    setNote("");
    setConfirmed(false);
    setContactChannel("WHATSAPP");
    setContactNote("");
    setNextFollowUpAt("");
    setMeetingDate("");
    setMeetingTime("");
    setMeetingLocation("");
    setMeetingNote("");
    setLossReason("");
    setLossNote("");
    setLossConfirmed(false);
    setFormError(null);
    resetMutation();
  }, [open, opportunity?.id, resetMutation]);

  if (!opportunity) return null;

  const finishClose = () => {
    setSelected(null);
    setFormError(null);
    onClose();
  };

  const close = () => {
    if (!mutation.isPending) finishClose();
  };

  const selectTransition = (option: OpportunityTransitionOptionDTO) => {
    setSelected(option);
    setFormError(null);
    setConfirmed(false);
  };

  const returnToSelection = () => {
    if (mutation.isPending) return;
    setSelected(null);
    setFormError(null);
  };

  const submit = (
    input: TransitionOpportunityInput,
    activities: ActivityDraft[] = []
  ) => {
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

  const submitSelected = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;

    if (selected.status === OpportunityStatus.CONTACTED) {
      const parsed = contactedFormSchema.safeParse({
        channel: contactChannel,
        note: contactNote,
        nextFollowUpAt
      });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? "Revise os dados do contato");
        return;
      }
      submitContacted(parsed.data);
      return;
    }

    if (selected.status === OpportunityStatus.MEETING) {
      const parsed = meetingFormSchema.safeParse({
        date: meetingDate,
        time: meetingTime,
        locationOrLink: meetingLocation,
        note: meetingNote
      });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? "Revise os dados da reunião");
        return;
      }
      submitMeeting(parsed.data);
      return;
    }

    if (selected.status === OpportunityStatus.LOST) {
      const parsed = lostReasonFormSchema.safeParse({
        lossReason,
        note: lossNote,
        confirmed: lossConfirmed
      });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? "Revise os dados da perda");
        return;
      }
      submitLost(parsed.data);
      return;
    }

    submitGeneric();
  };

  const choosing = selected === null;

  return (
    <Modal
      open={open}
      title="Mover etapa"
      description={`${opportunity.company.name} · etapa atual: ${OPPORTUNITY_STATUS_LABELS[opportunity.status]}`}
      eyebrow="Pipeline comercial"
      icon={<ArrowRight size={18} />}
      closeDisabled={mutation.isPending}
      onClose={close}
      footer={
        <>
          {!choosing ? (
            <button
              type="button"
              className="btn"
              onClick={returnToSelection}
              disabled={mutation.isPending}
            >
              Voltar
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            onClick={close}
            disabled={mutation.isPending}
          >
            Cancelar
          </button>
          {!choosing ? (
            <button
              type="submit"
              form="status-transition-form"
              className={`btn ${
                selected.status === OpportunityStatus.LOST
                  ? "btn-danger btn-danger-solid"
                  : "btn-primary"
              }`}
              disabled={mutation.isPending}
            >
              {mutation.isPending
                ? "Salvando..."
                : transitionActionLabel(selected.status)}
            </button>
          ) : null}
        </>
      }
    >
      {transitionsQuery.isLoading ? (
        <div className="loading-state">
          <span className="spinner spinner-sm" /> Consultando etapas disponíveis...
        </div>
      ) : null}
      {transitionsQuery.isError ? (
        <div className="alert-error" role="alert">
          {apiErrorMessage(transitionsQuery.error)}
        </div>
      ) : null}
      {formError ? (
        <div className="alert-error" role="alert">
          {formError}
        </div>
      ) : null}

      {choosing && transitionsQuery.data ? (
        transitionsQuery.data.length > 0 ? (
          <div className="section-stack">
            <p className="transition-guidance">
              Escolha apenas a próxima etapa real da negociação. O histórico será
              registrado automaticamente.
            </p>
            <div className="transition-option-list">
              {transitionsQuery.data.map((option) => (
                <button
                  key={option.status}
                  type="button"
                  className="transition-option"
                  onClick={() => selectTransition(option)}
                >
                  <span className="transition-option-copy">
                    <strong>{option.label}</strong>
                    <small>{TRANSITION_DESCRIPTIONS[option.status]}</small>
                  </span>
                  <span
                    className={`transition-option-action ${
                      option.requiresConfirmation ? "critical" : ""
                    }`}
                  >
                    {option.requiresConfirmation ? (
                      <AlertTriangle size={15} />
                    ) : (
                      <ArrowRight size={15} />
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="muted">
            Não há próximas etapas disponíveis para esta oportunidade.
          </p>
        )
      ) : null}

      {!choosing ? (
        <form
          id="status-transition-form"
          className="section-stack"
          onSubmit={submitSelected}
        >
          <div className="transition-route" aria-label="Mudança de etapa selecionada">
            <span>{OPPORTUNITY_STATUS_LABELS[opportunity.status]}</span>
            <ArrowRight size={16} aria-hidden="true" />
            <strong>{selected.label}</strong>
          </div>
          <div className="transition-context">
            {selected.status === OpportunityStatus.CONTACTED ? (
              <MessageCircle size={18} />
            ) : null}
            {selected.status === OpportunityStatus.MEETING ? (
              <CalendarDays size={18} />
            ) : null}
            {selected.status !== OpportunityStatus.CONTACTED &&
            selected.status !== OpportunityStatus.MEETING ? (
              <CheckCircle2 size={18} />
            ) : null}
            <div>
              <strong>O que esta mudança registra</strong>
              <p>{TRANSITION_DESCRIPTIONS[selected.status]}</p>
            </div>
          </div>

          {selected.status === OpportunityStatus.CONTACTED ? (
            <>
              <div className="field">
                <label htmlFor="transition-contact-channel">Canal utilizado</label>
                <select
                  id="transition-contact-channel"
                  className="select"
                  data-autofocus
                  value={contactChannel}
                  onChange={(event) =>
                    setContactChannel(
                      event.target.value as ContactedFormData["channel"]
                    )
                  }
                >
                  {CONTACT_CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {CHANNEL_LABELS[channel]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="transition-contact-note">
                  Resumo do contato <span className="field-optional">opcional</span>
                </label>
                <textarea
                  id="transition-contact-note"
                  className="textarea"
                  rows={3}
                  value={contactNote}
                  onChange={(event) => setContactNote(event.target.value)}
                  placeholder="Ex.: apresentou interesse e pediu mais informações"
                />
              </div>
              <div className="field">
                <label htmlFor="transition-follow-up">
                  Próximo follow-up <span className="field-optional">opcional</span>
                </label>
                <input
                  id="transition-follow-up"
                  className="input"
                  type="datetime-local"
                  value={nextFollowUpAt}
                  onChange={(event) => setNextFollowUpAt(event.target.value)}
                />
              </div>
            </>
          ) : null}

          {selected.status === OpportunityStatus.MEETING ? (
            <>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="transition-meeting-date">Data</label>
                  <input
                    id="transition-meeting-date"
                    className="input"
                    type="date"
                    data-autofocus
                    value={meetingDate}
                    onChange={(event) => setMeetingDate(event.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="transition-meeting-time">Horário</label>
                  <input
                    id="transition-meeting-time"
                    className="input"
                    type="time"
                    value={meetingTime}
                    onChange={(event) => setMeetingTime(event.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="transition-meeting-location">
                  Local ou link <span className="field-optional">opcional</span>
                </label>
                <input
                  id="transition-meeting-location"
                  className="input"
                  value={meetingLocation}
                  onChange={(event) => setMeetingLocation(event.target.value)}
                  placeholder="Endereço, Google Meet ou outro link"
                />
              </div>
              <div className="field">
                <label htmlFor="transition-meeting-note">
                  Observação <span className="field-optional">opcional</span>
                </label>
                <textarea
                  id="transition-meeting-note"
                  className="textarea"
                  rows={3}
                  value={meetingNote}
                  onChange={(event) => setMeetingNote(event.target.value)}
                />
              </div>
            </>
          ) : null}

          {selected.status === OpportunityStatus.LOST ? (
            <>
              <div className="field">
                <label htmlFor="transition-loss-reason">Motivo da perda</label>
                <select
                  id="transition-loss-reason"
                  className="select"
                  data-autofocus
                  value={lossReason}
                  onChange={(event) => setLossReason(event.target.value)}
                  required
                >
                  <option value="">Selecione um motivo</option>
                  {LOST_REASON_OPTIONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="transition-loss-note">
                  Observação <span className="field-optional">opcional</span>
                </label>
                <textarea
                  id="transition-loss-note"
                  className="textarea"
                  rows={3}
                  value={lossNote}
                  onChange={(event) => setLossNote(event.target.value)}
                />
              </div>
              <label className="checkbox-row transition-confirmation">
                <input
                  type="checkbox"
                  checked={lossConfirmed}
                  onChange={(event) => setLossConfirmed(event.target.checked)}
                />
                <span>
                  <strong>Confirmar perda</strong>
                  <small>Esta oportunidade sairá do fluxo comercial ativo.</small>
                </span>
              </label>
            </>
          ) : null}

          {selected.status !== OpportunityStatus.CONTACTED &&
          selected.status !== OpportunityStatus.MEETING &&
          selected.status !== OpportunityStatus.LOST ? (
            <>
              <div className="field">
                <label htmlFor="transition-note">
                  Observação <span className="field-optional">opcional</span>
                </label>
                <textarea
                  id="transition-note"
                  className="textarea"
                  rows={3}
                  data-autofocus
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Adicione um contexto para o histórico do CRM"
                />
              </div>
              {selected.requiresConfirmation ? (
                <label className="checkbox-row transition-confirmation">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  <span>
                    <strong>Confirmar mudança crítica</strong>
                    <small>Revise o destino antes de continuar.</small>
                  </span>
                </label>
              ) : null}
            </>
          ) : null}
        </form>
      ) : null}
    </Modal>
  );
}
