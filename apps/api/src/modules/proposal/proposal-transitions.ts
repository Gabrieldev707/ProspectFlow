import { ProposalStatus } from "@prospectflow/shared";

export type ProposalAction =
  | "mark-ready"
  | "mark-sent"
  | "mark-negotiating"
  | "accept"
  | "reject"
  | "cancel";

interface TransitionRule {
  from: ProposalStatus[];
  to: ProposalStatus;
}

/**
 * Status machine for proposals. EXPIRED is never set automatically —
 * an expired proposal is a UI hint, not a state transition (spec: proposta
 * expirada não marca automaticamente como perdida).
 */
export const PROPOSAL_TRANSITIONS: Record<ProposalAction, TransitionRule> = {
  "mark-ready": {
    from: [ProposalStatus.DRAFT],
    to: ProposalStatus.READY
  },
  "mark-sent": {
    from: [ProposalStatus.DRAFT, ProposalStatus.READY],
    to: ProposalStatus.SENT
  },
  "mark-negotiating": {
    from: [ProposalStatus.SENT, ProposalStatus.VIEWED],
    to: ProposalStatus.NEGOTIATING
  },
  accept: {
    from: [ProposalStatus.SENT, ProposalStatus.VIEWED, ProposalStatus.NEGOTIATING],
    to: ProposalStatus.ACCEPTED
  },
  reject: {
    from: [ProposalStatus.SENT, ProposalStatus.VIEWED, ProposalStatus.NEGOTIATING],
    to: ProposalStatus.REJECTED
  },
  cancel: {
    from: [
      ProposalStatus.DRAFT,
      ProposalStatus.READY,
      ProposalStatus.SENT,
      ProposalStatus.VIEWED,
      ProposalStatus.NEGOTIATING
    ],
    to: ProposalStatus.CANCELLED
  }
};

export function canTransition(action: ProposalAction, from: ProposalStatus): boolean {
  return PROPOSAL_TRANSITIONS[action].from.includes(from);
}

export function transitionTarget(action: ProposalAction): ProposalStatus {
  return PROPOSAL_TRANSITIONS[action].to;
}

/** Statuses in which scope, values and content can still be edited. */
export const EDITABLE_STATUSES: ProposalStatus[] = [
  ProposalStatus.DRAFT,
  ProposalStatus.READY
];

/** Statuses in which a proposal can be deleted. */
export const DELETABLE_STATUSES: ProposalStatus[] = [
  ProposalStatus.DRAFT,
  ProposalStatus.CANCELLED
];
