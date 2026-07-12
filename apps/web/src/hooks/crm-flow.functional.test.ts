import { afterEach, describe, expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import { api } from "../lib/api.js";
import { contactedFormSchema, lostReasonFormSchema } from "../lib/crm-forms.js";
import { buildContactedTransition, buildLostTransition } from "../lib/crm-status-activities.js";
import { getOpportunityTransitions } from "../services/crm-intelligence-api.js";
import { performOpportunityStatusUpdate } from "./use-crm-intelligence.js";

const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("functional CRM status flows", () => {
  it("consulta transições, move para CONTACTED e registra canal", async () => {
    const calls: Array<{ url?: string; data?: string }> = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push({ url: config.url, data: config.data as string | undefined });
      return {
        data: config.url?.endsWith("/transitions")
          ? [{ status: "CONTACTED", label: "Contatada", requiresConfirmation: false }]
          : { id: "opp-1", companyId: "company-1" },
        status: 200,
        statusText: "OK",
        headers: {},
        config
      };
    };
    api.defaults.adapter = adapter;

    const transitions = await getOpportunityTransitions("opp-1");
    expect(transitions.map((option) => option.status)).toContain("CONTACTED");

    const form = contactedFormSchema.parse({
      channel: "WHATSAPP",
      note: "Contato realizado",
      nextFollowUpAt: ""
    });
    const plan = buildContactedTransition(form);
    await performOpportunityStatusUpdate({
      opportunityId: "opp-1",
      companyId: "company-1",
      ...plan
    });

    expect(calls.map((call) => call.url)).toEqual([
      "/opportunities/opp-1/transitions",
      "/opportunities/opp-1/status",
      "/crm/activities"
    ]);
    expect(calls[2]?.data).toContain("WHATSAPP");
  });

  it("bloqueia LOST sem motivo e envia o motivo após confirmação", async () => {
    expect(lostReasonFormSchema.safeParse({
      lossReason: "",
      note: "",
      confirmed: true
    }).success).toBe(false);

    const calls: Array<{ url?: string; data?: string }> = [];
    api.defaults.adapter = async (config) => {
      calls.push({ url: config.url, data: config.data as string | undefined });
      return { data: { id: "opp-1" }, status: 200, statusText: "OK", headers: {}, config };
    };
    const plan = buildLostTransition(lostReasonFormSchema.parse({
      lossReason: "Projeto adiado",
      note: "Retomar depois",
      confirmed: true
    }));
    await performOpportunityStatusUpdate({ opportunityId: "opp-1", ...plan });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.data).toContain("Projeto adiado");
  });
});
