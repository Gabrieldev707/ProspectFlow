import { describe, expect, it } from "vitest";
import { ProposalStatus } from "@prospectflow/shared";
import {
  DELETABLE_STATUSES,
  EDITABLE_STATUSES,
  PROPOSAL_TRANSITIONS,
  canTransition,
  transitionTarget
} from "./proposal-transitions.js";

describe("proposal transitions", () => {
  it("permite o fluxo feliz: DRAFT → READY → SENT → NEGOTIATING → ACCEPTED", () => {
    expect(canTransition("mark-ready", ProposalStatus.DRAFT)).toBe(true);
    expect(canTransition("mark-sent", ProposalStatus.READY)).toBe(true);
    expect(canTransition("mark-negotiating", ProposalStatus.SENT)).toBe(true);
    expect(canTransition("accept", ProposalStatus.NEGOTIATING)).toBe(true);
  });

  it("permite enviar direto do rascunho", () => {
    expect(canTransition("mark-sent", ProposalStatus.DRAFT)).toBe(true);
  });

  it("bloqueia aceitar proposta não enviada", () => {
    expect(canTransition("accept", ProposalStatus.DRAFT)).toBe(false);
    expect(canTransition("accept", ProposalStatus.READY)).toBe(false);
  });

  it("bloqueia transições a partir de estados terminais", () => {
    for (const terminal of [
      ProposalStatus.ACCEPTED,
      ProposalStatus.REJECTED,
      ProposalStatus.CANCELLED
    ]) {
      expect(canTransition("mark-sent", terminal)).toBe(false);
      expect(canTransition("accept", terminal)).toBe(false);
      expect(canTransition("reject", terminal)).toBe(false);
      expect(canTransition("cancel", terminal)).toBe(false);
    }
  });

  it("recusar exige proposta enviada/visualizada/em negociação", () => {
    expect(canTransition("reject", ProposalStatus.SENT)).toBe(true);
    expect(canTransition("reject", ProposalStatus.VIEWED)).toBe(true);
    expect(canTransition("reject", ProposalStatus.NEGOTIATING)).toBe(true);
    expect(canTransition("reject", ProposalStatus.DRAFT)).toBe(false);
  });

  it("nenhuma transição leva a EXPIRED (expiração nunca é automática)", () => {
    for (const rule of Object.values(PROPOSAL_TRANSITIONS)) {
      expect(rule.to).not.toBe(ProposalStatus.EXPIRED);
    }
  });

  it("alvos das transições estão corretos", () => {
    expect(transitionTarget("mark-sent")).toBe(ProposalStatus.SENT);
    expect(transitionTarget("accept")).toBe(ProposalStatus.ACCEPTED);
    expect(transitionTarget("reject")).toBe(ProposalStatus.REJECTED);
  });

  it("edição e exclusão são restritas aos status corretos", () => {
    expect(EDITABLE_STATUSES).toEqual([ProposalStatus.DRAFT, ProposalStatus.READY]);
    expect(DELETABLE_STATUSES).toEqual([ProposalStatus.DRAFT, ProposalStatus.CANCELLED]);
  });
});
