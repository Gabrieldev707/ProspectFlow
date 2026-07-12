import { type ConfidenceLevel } from "@prospectflow/shared";
import { formatConfidence } from "../lib/crm-presentation.js";

interface ConfidenceBadgeProps {
  confidence: ConfidenceLevel;
  label?: string;
}

export function ConfidenceBadge({
  confidence,
  label = "Confiança"
}: ConfidenceBadgeProps) {
  return (
    <span className={`badge confidence-badge confidence-${confidence.toLowerCase()}`}>
      {label ? `${label}: ` : ""}{formatConfidence(confidence)}
    </span>
  );
}
