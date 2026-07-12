import { type RegisterEvidenceInput } from "@prospectflow/database";
import {
  ConfidenceLevel,
  EvidenceField,
  EvidenceSource,
  ExtractionMethod,
  type CompanyEvidenceCandidate,
  type ExternalCompany
} from "@prospectflow/shared";

interface EvidenceRegistrar {
  registerEvidence(input: RegisterEvidenceInput): Promise<unknown>;
}

export interface ProviderEvidenceContext {
  organizationId: string;
  companyId: string;
  searchId?: string | null;
  runId?: string | null;
}

function sourceForProvider(provider: string) {
  if (provider === "geoapify") return EvidenceSource.GEOAPIFY;
  if (provider === "google") return EvidenceSource.GOOGLE_PLACES;
  return null;
}

export function providerEvidenceCandidates(
  company: ExternalCompany
): CompanyEvidenceCandidate[] {
  const source = sourceForProvider(company.provider);
  if (!source) return [];

  const candidates: CompanyEvidenceCandidate[] = [];
  const add = (
    field: CompanyEvidenceCandidate["field"],
    value: string | null,
    confidence: CompanyEvidenceCandidate["confidence"]
  ) => {
    if (!value?.trim()) return;
    candidates.push({
      field,
      value: value.trim(),
      normalizedValue: "",
      source,
      sourceUrl: company.googleMapsUrl,
      extractionMethod: ExtractionMethod.API,
      confidence
    });
  };

  add(EvidenceField.BUSINESS_NAME, company.name, ConfidenceLevel.HIGH);
  add(EvidenceField.ADDRESS, company.addressLine, ConfidenceLevel.HIGH);
  add(EvidenceField.WEBSITE, company.websiteUrl, ConfidenceLevel.HIGH);
  add(
    EvidenceField.PHONE,
    company.phone,
    company.provider === "google" ? ConfidenceLevel.HIGH : ConfidenceLevel.MEDIUM
  );
  add(EvidenceField.WHATSAPP, company.whatsapp, ConfidenceLevel.MEDIUM);
  add(EvidenceField.EMAIL, company.email, ConfidenceLevel.MEDIUM);
  add(EvidenceField.INSTAGRAM, company.instagramUrl, ConfidenceLevel.MEDIUM);

  return candidates;
}

export async function registerProviderEvidence(
  registrar: EvidenceRegistrar,
  context: ProviderEvidenceContext,
  company: ExternalCompany
): Promise<void> {
  for (const candidate of providerEvidenceCandidates(company)) {
    await registrar.registerEvidence({
      ...context,
      providerRecordId: company.externalId,
      candidate
    });
  }
}
