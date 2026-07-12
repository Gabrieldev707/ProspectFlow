import { z } from "zod";
import { OpportunityStatus } from "@prospectflow/shared";

export const LOST_REASON_OPTIONS = [
  "Sem interesse",
  "Preço",
  "Não respondeu",
  "Já possui fornecedor",
  "Contato inválido",
  "Projeto adiado",
  "Outro"
] as const;

export const CONTACT_CHANNELS = [
  "WHATSAPP",
  "PHONE",
  "INSTAGRAM",
  "EMAIL",
  "OTHER"
] as const;

export const statusTransitionFormSchema = z
  .object({
    to: z.nativeEnum(OpportunityStatus),
    requiresConfirmation: z.boolean(),
    confirmed: z.boolean(),
    note: z.string().trim().max(2000).optional()
  })
  .superRefine((value, context) => {
    if (value.requiresConfirmation && !value.confirmed) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmed"],
        message: "Confirme esta mudança de status"
      });
    }
  });

export const lostReasonFormSchema = z.object({
  lossReason: z.string().trim().min(1, "Informe o motivo da perda").max(1000),
  note: z.string().trim().max(2000).optional(),
  confirmed: z.boolean().refine((value) => value, {
    message: "Confirme a perda da oportunidade"
  })
});

export const contactedFormSchema = z.object({
  channel: z.enum(CONTACT_CHANNELS),
  note: z.string().trim().max(2000).optional(),
  nextFollowUpAt: z.string().optional()
});

export const meetingFormSchema = z.object({
  date: z.string().min(1, "Informe a data"),
  time: z.string().min(1, "Informe o horário"),
  locationOrLink: z.string().trim().max(500).optional(),
  note: z.string().trim().max(2000).optional()
});

export type StatusTransitionFormData = z.infer<typeof statusTransitionFormSchema>;
export type LostReasonFormData = z.infer<typeof lostReasonFormSchema>;
export type ContactedFormData = z.infer<typeof contactedFormSchema>;
export type MeetingFormData = z.infer<typeof meetingFormSchema>;
