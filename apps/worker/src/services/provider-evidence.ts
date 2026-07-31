import {
  InvalidEvidenceValueError,
  type RegisterEvidenceInput
} from "@prospectflow/database";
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

export interface ProviderEvidenceResult {
  registered: number;
  /** Campos descartados por valor inválido — problema do DADO, não do sistema. */
  skipped: { field: string; value: string; reason: string }[];
}

/**
 * Registra as evidências do provider, campo a campo.
 *
 * O loop é isolado por candidato de propósito: um telefone 0800, um DDD que não
 * existe ou um CNPJ com dígito verificador errado são DADO RUIM DA FONTE — coisa
 * rotineira em OSM e na Receita. Antes, a exceção de validação abortava o laço e
 * derrubava o enriquecimento inteiro da empresa por causa de um único campo.
 *
 * Só InvalidEvidenceValueError é tolerado. Falha de banco ou de rede continua
 * subindo: engolir isso esconderia uma quebra real atrás de um "lead sem dados".
 */
export async function registerProviderEvidence(
  registrar: EvidenceRegistrar,
  context: ProviderEvidenceContext,
  company: ExternalCompany
): Promise<ProviderEvidenceResult> {
  const result: ProviderEvidenceResult = { registered: 0, skipped: [] };

  for (const candidate of providerEvidenceCandidates(company)) {
    try {
      await registrar.registerEvidence({
        ...context,
        providerRecordId: company.externalId,
        candidate
      });
      result.registered += 1;
    } catch (error) {
      if (error instanceof InvalidEvidenceValueError) {
        result.skipped.push({
          field: candidate.field,
          value: candidate.value,
          reason: error.message
        });
        continue;
      }
      throw error;
    }
  }

  return result;
}
