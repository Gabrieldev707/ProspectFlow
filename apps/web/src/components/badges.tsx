import {
  type OpportunityPriority,
  type OpportunityStatus,
  type RecommendedService,
  type SearchStatus
} from "@prospectflow/shared";
import {
  OPPORTUNITY_STATUS_BADGE,
  OPPORTUNITY_STATUS_LABELS,
  PRIORITY_BADGE,
  PRIORITY_LABELS,
  SEARCH_STATUS_BADGE,
  SEARCH_STATUS_LABELS,
  SERVICE_LABELS,
  scoreBadgeStyle
} from "../lib/labels.js";

export function ScoreBadge({ score }: { score: number }) {
  return (
    <span className="score-badge" style={scoreBadgeStyle(score)}>
      {score}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: OpportunityPriority }) {
  return (
    <span className={`badge ${PRIORITY_BADGE[priority]}`}>
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function OpportunityStatusBadge({ status }: { status: OpportunityStatus }) {
  return (
    <span className={`badge ${OPPORTUNITY_STATUS_BADGE[status]}`}>
      {OPPORTUNITY_STATUS_LABELS[status]}
    </span>
  );
}

export function SearchStatusBadge({ status }: { status: SearchStatus }) {
  return (
    <span className={`badge ${SEARCH_STATUS_BADGE[status]}`}>
      {SEARCH_STATUS_LABELS[status]}
    </span>
  );
}

export function ServiceBadge({ service }: { service: RecommendedService }) {
  return <span className="badge badge-blue">{SERVICE_LABELS[service]}</span>;
}
