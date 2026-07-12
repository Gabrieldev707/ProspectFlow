import type { OpportunityDTO } from "@prospectflow/shared";
import { SERVICE_LABELS } from "../lib/labels.js";
import { ConfidenceBadge } from "./ConfidenceBadge.js";
import { MissingDataList } from "./MissingDataList.js";

interface RecommendationDetailsProps {
  opportunity: OpportunityDTO;
}

export function RecommendationDetails({ opportunity }: RecommendationDetailsProps) {
  const primary = opportunity.recommendedService === "UNKNOWN"
    ? "Levantamento necessário"
    : SERVICE_LABELS[opportunity.recommendedService];

  return (
    <section className="intelligence-panel" aria-labelledby="recommendation-title">
      <div className="intelligence-panel-heading">
        <div>
          <h3 id="recommendation-title">Recomendação de serviço</h3>
          <strong>{primary}</strong>
        </div>
        <ConfidenceBadge confidence={opportunity.recommendationConfidence} />
      </div>

      {opportunity.recommendationReasons.length > 0 ? (
        <ul className="reason-list">
          {opportunity.recommendationReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}

      {opportunity.recommendationAlternatives.length > 0 ? (
        <p className="small">
          <b>Alternativas:</b>{" "}
          {opportunity.recommendationAlternatives
            .map((service) => SERVICE_LABELS[service])
            .join(", ")}
        </p>
      ) : null}

      <div>
        <h4>Informações para confirmar</h4>
        <MissingDataList items={opportunity.recommendationMissingInformation} />
      </div>
    </section>
  );
}
