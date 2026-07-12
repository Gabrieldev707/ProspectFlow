import { describe, expect, it } from "vitest";
import {
  contactedFormSchema,
  lostReasonFormSchema,
  statusTransitionFormSchema
} from "./crm-forms.js";
import {
  buildContactedTransition,
  buildLostTransition
} from "./crm-status-activities.js";

describe("CRM status forms and activity plans", () => {
  it("exige confirmação em uma transição crítica retornada pela API", () => {
    expect(statusTransitionFormSchema.safeParse({
      to: "WON",
      requiresConfirmation: true,
      confirmed: false,
      note: ""
    }).success).toBe(false);
    expect(statusTransitionFormSchema.safeParse({
      to: "REVIEWED",
      requiresConfirmation: false,
      confirmed: false,
      note: ""
    }).success).toBe(true);
  });

  it("bloqueia LOST sem motivo e prepara o payload confirmado", () => {
    expect(lostReasonFormSchema.safeParse({
      lossReason: "",
      note: "",
      confirmed: true
    }).success).toBe(false);
    const parsed = lostReasonFormSchema.parse({
      lossReason: "Preço",
      note: "Sem verba agora",
      confirmed: true
    });
    expect(buildLostTransition(parsed).input).toEqual({
      to: "LOST",
      confirmed: true,
      note: "Sem verba agora",
      lossReason: "Preço"
    });
  });

  it("mapeia PHONE para CALL e prepara follow-up após CONTACTED", () => {
    const parsed = contactedFormSchema.parse({
      channel: "PHONE",
      note: "Conversa inicial",
      nextFollowUpAt: "2026-08-10T10:30"
    });
    const plan = buildContactedTransition(parsed);

    expect(plan.input.to).toBe("CONTACTED");
    expect(plan.activities[0]?.type).toBe("CALL");
    expect(plan.activities[1]?.type).toBe("FOLLOW_UP");
  });
});
