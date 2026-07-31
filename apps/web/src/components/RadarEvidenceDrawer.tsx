import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Phone
} from "lucide-react";
import { Link } from "react-router-dom";
import type { CompanyDTO, CompanyEvidenceDTO, RecommendedService } from "@prospectflow/shared";
import { ConfidenceBadge } from "./ConfidenceBadge.js";
import { Modal } from "./Modal.js";
import { ErrorState, LoadingState } from "./states.js";
import { useCompanyEvidence } from "../hooks/use-data-engine.js";
import { apiErrorMessage } from "../lib/api.js";
import { formatDateTime } from "../lib/labels.js";

const EVIDENCE_LABELS: Record<string, string> = {
  PHONE: "Telefone",
  WHATSAPP: "WhatsApp",
  WEBSITE: "Website",
  INSTAGRAM: "Instagram",
  EMAIL: "E-mail",
  CNPJ: "CNPJ",
  ADDRESS: "Endereço",
  BUSINESS_NAME: "Nome comercial"
};

function suggestedService(company: CompanyDTO): RecommendedService {
  return company.websiteUrl ? "WEBSITE_REDESIGN" : "INSTITUTIONAL_WEBSITE";
}

function evidenceStatus(evidence: CompanyEvidenceDTO) {
  if (evidence.status === "ACCEPTED") {
    return <span className="badge badge-green"><CheckCircle2 size={12} /> Aceita</span>;
  }
  if (evidence.status === "REJECTED" || evidence.status === "SUPERSEDED") {
    return <span className="badge badge-gray">Descartada</span>;
  }
  return <span className="badge badge-yellow"><AlertCircle size={12} /> Em revisão</span>;
}

interface RadarEvidenceDrawerProps {
  company: CompanyDTO | null;
  onClose(): void;
}

export function RadarEvidenceDrawer({ company, onClose }: RadarEvidenceDrawerProps) {
  const evidenceQuery = useCompanyEvidence(company?.id ?? null);
  const evidence = evidenceQuery.data?.items ?? [];
  const service = company ? suggestedService(company) : "INSTITUTIONAL_WEBSITE";

  return (
    <Modal
      open={Boolean(company)}
      title={company?.name ?? "Evidências da empresa"}
      description="Dados normalizados, origem e confiança do Data Engine"
      eyebrow="Evidências do Radar"
      icon={<Building2 size={19} />}
      size="lg"
      onClose={onClose}
      footer={
        company ? (
          <>
            <button type="button" className="btn" onClick={onClose}>Fechar</button>
            <Link
              className="btn btn-primary"
              to={`/app/proposals/new?companyId=${encodeURIComponent(company.id)}&service=${service}`}
            >
              Criar proposta para este lead <ArrowRight size={16} />
            </Link>
          </>
        ) : undefined
      }
    >
      {company ? (
        <div className="radar-evidence-content">
          <section className="radar-company-summary" aria-label="Resumo da empresa">
            <span className="radar-company-avatar"><Building2 size={20} /></span>
            <div>
              <strong>{company.category ?? "Categoria não informada"}</strong>
              <span>
                {[company.addressLine, company.district, company.city, company.state]
                  .filter(Boolean)
                  .join(" · ") || "Endereço não informado"}
              </span>
            </div>
          </section>

          <div className="radar-contact-grid">
            <div><Phone size={16} /><span>Telefone</span><strong>{company.phone ?? "Não confirmado"}</strong></div>
            <div><Phone size={16} /><span>WhatsApp</span><strong>{company.whatsapp ?? "Não confirmado"}</strong></div>
            <div><Globe size={16} /><span>Website</span><strong>{company.websiteUrl ?? "Não confirmado"}</strong></div>
            <div><Globe size={16} /><span>Instagram</span><strong>{company.instagramUrl ?? "Não confirmado"}</strong></div>
          </div>

          <section className="radar-evidence-section">
            <div className="radar-section-heading">
              <div>
                <h3>Histórico de evidências</h3>
                <p>UNKNOWN significa que o dado ainda não foi confirmado e não conta como lacuna.</p>
              </div>
              {evidenceQuery.data ? (
                <span className="badge badge-blue">{evidenceQuery.data.total} registros</span>
              ) : null}
            </div>

            {evidenceQuery.isLoading ? (
              <LoadingState label="Consultando evidências..." />
            ) : evidenceQuery.isError ? (
              <ErrorState
                message={apiErrorMessage(evidenceQuery.error)}
                onRetry={() => void evidenceQuery.refetch()}
              />
            ) : evidence.length === 0 ? (
              <div className="radar-evidence-empty">
                <AlertCircle size={18} />
                <div>
                  <strong>Nenhuma evidência registrada ainda</strong>
                  <span>O worker pode estar processando o enriquecimento desta empresa.</span>
                </div>
              </div>
            ) : (
              <div className="radar-evidence-list">
                {evidence.map((item) => (
                  <article key={item.id} className="radar-evidence-item">
                    <div className="radar-evidence-item-main">
                      <span>{EVIDENCE_LABELS[item.field] ?? item.field}</span>
                      <strong>{item.value}</strong>
                      <small>
                        {item.source.replaceAll("_", " ")} · {item.extractionMethod.replaceAll("_", " ")} · {formatDateTime(item.lastSeenAt)}
                      </small>
                    </div>
                    <div className="radar-evidence-meta">
                      <ConfidenceBadge confidence={item.confidence} label="" />
                      {evidenceStatus(item)}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Modal>
  );
}
