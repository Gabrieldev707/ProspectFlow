import type { OpportunityDTO } from "@prospectflow/shared";
import { ConfidenceBadge } from "./ConfidenceBadge.js";
import { MissingDataList } from "./MissingDataList.js";

interface OpportunityScoreBreakdownProps {
  opportunity: OpportunityDTO;
}

export function OpportunityScoreBreakdown({
  opportunity
}: OpportunityScoreBreakdownProps) {
  return (
    <section className="intelligence-panel" aria-labelledby="score-breakdown-title">
      <div className="intelligence-panel-heading">
        <div>
          <h3 id="score-breakdown-title">Composição do score</h3>
          <p className="muted small">{opportunity.scoreConfidenceReason}</p>
        </div>
        <ConfidenceBadge confidence={opportunity.scoreConfidence} />
      </div>

      <div className="score-point-summary">
        <span>Positivos: +{opportunity.scorePositivePoints}</span>
        <span>Negativos: {opportunity.scoreNegativePoints}</span>
        <strong>Total: {opportunity.score}</strong>
      </div>

      {opportunity.scoreBreakdown.length > 0 ? (
        <ul className="score-breakdown-list">
          {opportunity.scoreBreakdown.map((item) => (
            <li key={item.code}>
              <strong className={item.value >= 0 ? "score-positive" : "score-negative"}>
                {item.value >= 0 ? "+" : ""}{item.value}
              </strong>
              <span><b>{item.label}</b><small>{item.category} · {item.reason}</small></span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Ainda não há composição detalhada para este registro.</p>
      )}

      <div>
        <h4>Dados ausentes</h4>
        <MissingDataList items={opportunity.scoreMissingInformation} />
      </div>
    </section>
  );
}
