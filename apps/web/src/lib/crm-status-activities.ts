import {
  OpportunityStatus,
  type ActivityType,
  type CreateActivityInput,
  type TransitionOpportunityInput
} from "@prospectflow/shared";
import type {
  ContactedFormData,
  LostReasonFormData,
  MeetingFormData
} from "./crm-forms.js";

export type ActivityDraft = Omit<CreateActivityInput, "opportunityId">;

export interface StatusTransitionPlan {
  input: TransitionOpportunityInput;
  activities: ActivityDraft[];
}

const CONTACT_ACTIVITY_TYPE: Record<ContactedFormData["channel"], ActivityType> = {
  WHATSAPP: "WHATSAPP",
  PHONE: "CALL",
  INSTAGRAM: "INSTAGRAM",
  EMAIL: "EMAIL",
  OTHER: "NOTE"
};

export function buildContactedTransition(
  data: ContactedFormData
): StatusTransitionPlan {
  const activities: ActivityDraft[] = [{
    type: CONTACT_ACTIVITY_TYPE[data.channel],
    title: `Contato realizado por ${data.channel.toLowerCase()}`,
    description: data.note?.trim() || null,
    scheduledAt: null
  }];
  if (data.nextFollowUpAt) {
    activities.push({
      type: "FOLLOW_UP",
      title: "Próximo follow-up",
      description: data.note?.trim() || null,
      scheduledAt: new Date(data.nextFollowUpAt)
    });
  }
  return {
    input: {
      to: OpportunityStatus.CONTACTED,
      confirmed: false,
      note: data.note?.trim() || null
    },
    activities
  };
}

export function buildMeetingTransition(data: MeetingFormData): StatusTransitionPlan {
  const details = [data.locationOrLink, data.note].filter(Boolean).join(" · ");
  return {
    input: {
      to: OpportunityStatus.MEETING,
      confirmed: false,
      note: data.note?.trim() || null
    },
    activities: [{
      type: "MEETING",
      title: "Reunião agendada",
      description: details || null,
      scheduledAt: new Date(`${data.date}T${data.time}`)
    }]
  };
}

export function buildLostTransition(data: LostReasonFormData): StatusTransitionPlan {
  return {
    input: {
      to: OpportunityStatus.LOST,
      confirmed: data.confirmed,
      note: data.note?.trim() || null,
      lossReason: data.lossReason
    },
    activities: []
  };
}
