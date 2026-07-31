import { afterEach, describe, expect, it } from "vitest";
import type { AxiosAdapter } from "axios";
import type { HermesApprovalDTO } from "@prospectflow/shared";
import { api } from "../lib/api.js";
import {
  analyzeOpportunity,
  approveHermesAction,
  hermesContactHref,
  listHermesApprovals,
  rejectHermesAction
} from "./hermes-api.js";

const originalAdapter = api.defaults.adapter;

afterEach(() => { api.defaults.adapter = originalAdapter; });

describe("Hermes API client", () => {
  it("uses the authenticated Hermes endpoints", async () => {
    const calls: string[] = [];
    api.defaults.adapter = (async (config) => {
      calls.push(`${config.method} ${config.url}`);
      return { data: config.method === "get" ? [] : {}, status: 200, statusText: "OK", headers: {}, config };
    }) as AxiosAdapter;
    await listHermesApprovals();
    await analyzeOpportunity("opp-1");
    await approveHermesAction("approval-1", { editedMessage: "Texto" });
    await rejectHermesAction("approval-2", { rejectionReason: "Serviço incorreto" });
    expect(calls).toEqual([
      "get /hermes/approvals",
      "post /hermes/analyze/opp-1",
      "post /hermes/approvals/approval-1/approve",
      "post /hermes/approvals/approval-2/reject"
    ]);
  });

  it("builds encoded Click-to-Chat destinations without mutating the draft", () => {
    const approval = {
      company: { whatsapp: "+55 (19) 99999-9999", phone: null, email: null, instagramUrl: null },
      decision: { recommendedChannel: "WHATSAPP" }
    } as HermesApprovalDTO;
    expect(hermesContactHref(approval, "Olá & tudo bem?")).toBe(
      "https://wa.me/5519999999999?text=Ol%C3%A1%20%26%20tudo%20bem%3F"
    );
  });

  it("lead da Receita: o wa.me sai COM o código do país", () => {
    // O formato exato que assemblePhone() grava, e whatsapp sempre null. O código
    // antigo fazia apenas .replace(/\D/g,"") e produzia "wa.me/11987654321" — sem
    // o 55, um link que o WhatsApp recusa. Era todo lead da Receita nisso.
    const approval = {
      company: { whatsapp: null, phone: "(11) 98765-4321", email: null, instagramUrl: null },
      decision: { recommendedChannel: "WHATSAPP" }
    } as HermesApprovalDTO;
    expect(hermesContactHref(approval, "Oi")).toBe("https://wa.me/5511987654321?text=Oi");
  });

  it("PHONE gera URI válida — antes saía tel:(11) 98765-4321", () => {
    const approval = {
      company: { whatsapp: null, phone: "(11) 3333-4444", email: null, instagramUrl: null },
      decision: { recommendedChannel: "PHONE" }
    } as HermesApprovalDTO;
    expect(hermesContactHref(approval, "Oi")).toBe("tel:+551133334444");
  });

  it("Instagram sem esquema não vira link relativo dentro do SPA", () => {
    // normalizeUrl() grava "instagram.com/loja". Num href isso navegaria para
    // /app/approvals/instagram.com/loja em vez de sair do app.
    const approval = {
      company: { whatsapp: null, phone: null, email: null, instagramUrl: "instagram.com/loja" },
      decision: { recommendedChannel: "INSTAGRAM" }
    } as HermesApprovalDTO;
    expect(hermesContactHref(approval, "Oi")).toBe("https://instagram.com/loja");
  });

  it("número impossível devolve null em vez de um link quebrado", () => {
    const approval = {
      company: { whatsapp: null, phone: "0800 123 4567", email: null, instagramUrl: null },
      decision: { recommendedChannel: "WHATSAPP" }
    } as HermesApprovalDTO;
    expect(hermesContactHref(approval, "Oi")).toBeNull();
  });
});
