import { describe, expect, it } from "vitest";
import { OpportunityStatus } from "@prospectflow/shared";
import {
  allowedTransitionsFor,
  isOpportunityTransitionAllowed,
  transitionRequiresConfirmation
} from "./opportunity-status-transition.service.js";

describe("OpportunityStatusTransitionService rules", () => {
  it("expõe somente as transições operacionais permitidas", () => {
    expect(allowedTransitionsFor(OpportunityStatus.NEW)).toEqual([
      OpportunityStatus.REVIEWED,
      OpportunityStatus.CONTACT_READY
    ]);
    expect(allowedTransitionsFor(OpportunityStatus.PROPOSAL)).toEqual([
      OpportunityStatus.WON,
      OpportunityStatus.MEETING,
      OpportunityStatus.LOST
    ]);
    expect(allowedTransitionsFor(OpportunityStatus.ARCHIVED)).toEqual([]);
  });

  it("rejeita saltos de etapa não previstos", () => {
    expect(
      isOpportunityTransitionAllowed(OpportunityStatus.NEW, OpportunityStatus.WON)
    ).toBe(false);
    expect(
      isOpportunityTransitionAllowed(
        OpportunityStatus.CONTACT_READY,
        OpportunityStatus.CONTACTED
      )
    ).toBe(true);
  });

  it("marca ganhos, perdas e arquivamentos como movimentos críticos", () => {
    expect(transitionRequiresConfirmation(OpportunityStatus.WON)).toBe(true);
    expect(transitionRequiresConfirmation(OpportunityStatus.LOST)).toBe(true);
    expect(transitionRequiresConfirmation(OpportunityStatus.ARCHIVED)).toBe(true);
    expect(transitionRequiresConfirmation(OpportunityStatus.REVIEWED)).toBe(false);
  });
});
