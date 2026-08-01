import { DEFAULT_PROVIDER_CAPABILITIES, PRIORITY_THRESHOLDS } from "../constants.js";
import {
  BusinessStatus,
  ConfidenceLevel,
  OpportunityPriority,
  WebsitePresence,
  type ConfidenceLevel as ConfidenceLevelValue,
  type WebsitePresence as WebsitePresenceValue
} from "../enums.js";
import { type PlacesProviderCapabilities } from "../types.js";

export type ScoreBreakdownCategory =
  | "DIGITAL"
  | "REPUTATION"
  | "CONTACT"
  | "BUSINESS"
  | "RISK";

export interface ScoreBreakdownItem {
  code: string;
  label: string;
  category: ScoreBreakdownCategory;
  value: number;
  reason: string;
}

export interface ScoringBusinessInput {
  rating: number | null;
  reviewsCount: number | null;
  businessStatus: BusinessStatus | null;
  hasPhone: boolean;
  hasWhatsapp: boolean;
  hasInstagram: boolean;
  hasEmail: boolean;
  hasFullAddress: boolean;
  isNationalFranchise: boolean;
}

export interface ScoringWebsiteInput {
  analysisAvailable: boolean;
  isDown: boolean;
  hasSsl: boolean;
  isResponsive: boolean;
  isOutdated: boolean;
  isVerySlow: boolean;
  hasCta: boolean;
  hasWhatsappOrForm: boolean;
  seoScore: number;
  performanceScore: number;
}

export interface ScoringInput {
  business: ScoringBusinessInput;
  /**
   * Explicit website knowledge state. A provider not returning a URL is
   * UNKNOWN — never treated as proof of absence. VERIFIED_ABSENT requires
   * a dedicated verification step.
   */
  websitePresence: WebsitePresenceValue;
  /** Technical analysis of the site — only meaningful when PRESENT. */
  website: ScoringWebsiteInput | null;
  /** What the source provider is able to supply (defaults to full). */
  capabilities?: PlacesProviderCapabilities;
}

export interface ScoringResult {
  score: number;
  priority: OpportunityPriority;
  breakdown: ScoreBreakdownItem[];
  positivePoints: number;
  negativePoints: number;
  confidence: ConfidenceLevelValue;
  confidenceReason: string;
  missingInformation: string[];
  reasons: string[];
  risks: string[];
}

type SignalInput = Omit<ScoreBreakdownItem, "reason"> & { reason?: string };

function signal(input: SignalInput): ScoreBreakdownItem {
  return { ...input, reason: input.reason ?? input.label };
}

interface MissingInformation {
  /** Everything unknown about the record — always shown to the user. */
  display: string[];
  /** Only the gaps the provider could have filled — drives confidence. */
  confidenceRelevantCount: number;
}

export class OpportunityScoringService {
  score(input: ScoringInput): ScoringResult {
    const { business, website, websitePresence } = input;
    const capabilities = input.capabilities ?? DEFAULT_PROVIDER_CAPABILITIES;
    const missing = this.collectMissingInformation(
      business,
      website,
      websitePresence,
      capabilities
    );

    if (business.businessStatus === BusinessStatus.CLOSED_PERMANENTLY) {
      const breakdown = [
        signal({
          code: "BUSINESS_CLOSED_PERMANENTLY",
          label: "Empresa permanentemente fechada",
          category: "RISK",
          value: -100
        })
      ];
      return this.result(0, breakdown, missing);
    }

    const breakdown: ScoreBreakdownItem[] = [];
    this.collectWebsiteSignals(websitePresence, website, breakdown);
    this.collectBusinessSignals(business, breakdown);
    this.collectRiskSignals(business, websitePresence, breakdown);
    this.collectValidationBonus(business, websitePresence, capabilities, breakdown);

    const raw = breakdown.reduce((sum, item) => sum + item.value, 0);
    return this.result(
      Math.max(0, Math.min(100, Math.round(raw))),
      breakdown,
      missing
    );
  }

  priorityFor(score: number): OpportunityPriority {
    if (score >= PRIORITY_THRESHOLDS.VERY_HIGH) return OpportunityPriority.VERY_HIGH;
    if (score >= PRIORITY_THRESHOLDS.HIGH) return OpportunityPriority.HIGH;
    if (score >= PRIORITY_THRESHOLDS.MEDIUM) return OpportunityPriority.MEDIUM;
    return OpportunityPriority.LOW;
  }

  private result(
    score: number,
    breakdown: ScoreBreakdownItem[],
    missing: MissingInformation
  ): ScoringResult {
    const positivePoints = breakdown
      .filter((item) => item.value > 0)
      .reduce((sum, item) => sum + item.value, 0);
    const negativePoints = breakdown
      .filter((item) => item.value < 0)
      .reduce((sum, item) => sum + item.value, 0);
    // Confidence only counts gaps the provider COULD have filled — a field
    // the source never offers (e.g., ratings on OSM data) is still listed
    // as missing information but does not degrade confidence.
    const confidence = this.confidenceFor(missing.confidenceRelevantCount);

    return {
      score,
      priority: this.priorityFor(score),
      breakdown,
      positivePoints,
      negativePoints,
      confidence,
      confidenceReason: this.confidenceReason(confidence, missing.display),
      missingInformation: missing.display,
      reasons: breakdown.filter((item) => item.value > 0).map((item) => item.reason),
      risks: breakdown.filter((item) => item.value < 0).map((item) => item.reason)
    };
  }

  private confidenceFor(missingCount: number): ConfidenceLevelValue {
    if (missingCount <= 1) return ConfidenceLevel.HIGH;
    if (missingCount <= 3) return ConfidenceLevel.MEDIUM;
    return ConfidenceLevel.LOW;
  }

  private confidenceReason(
    confidence: ConfidenceLevelValue,
    missingInformation: string[]
  ): string {
    if (missingInformation.length === 0) {
      return "Os principais dados comerciais e digitais foram encontrados.";
    }
    const missing = missingInformation.slice(0, 3).join(", ");
    if (confidence === ConfidenceLevel.LOW) {
      return `Pontuação preliminar: faltam dados importantes sobre ${missing}.`;
    }
    return `Pontuação calculada com os dados disponíveis; faltam ${missing}.`;
  }

  private collectMissingInformation(
    business: ScoringBusinessInput,
    website: ScoringWebsiteInput | null,
    websitePresence: WebsitePresenceValue,
    capabilities: PlacesProviderCapabilities
  ): MissingInformation {
    const display: string[] = [];
    let confidenceRelevantCount = 0;

    const add = (label: string, providerCouldSupply: boolean) => {
      display.push(label);
      if (providerCouldSupply) confidenceRelevantCount += 1;
    };

    if (business.rating === null) add("nota", capabilities.ratings);
    if (business.reviewsCount === null) {
      add("quantidade de avaliações", capabilities.reviewsCount);
    }
    if (business.businessStatus === null) {
      add("status do negócio", capabilities.reliableBusinessStatus);
    }
    if (!business.hasPhone && !business.hasWhatsapp && !business.hasEmail) {
      add("canal de contato", true);
    }
    if (!business.hasInstagram) add("Instagram", true);
    if (!business.hasFullAddress) add("endereço completo", true);
    if (websitePresence === WebsitePresence.UNKNOWN) {
      add("presença digital", true);
    }
    if (
      websitePresence === WebsitePresence.PRESENT &&
      website &&
      !website.analysisAvailable
    ) {
      add("análise do site", true);
    }

    return { display, confidenceRelevantCount };
  }

  private collectWebsiteSignals(
    websitePresence: WebsitePresenceValue,
    website: ScoringWebsiteInput | null,
    breakdown: ScoreBreakdownItem[]
  ): void {
    // Absence of a URL in the provider is NOT proof of absence of a site.
    // Full weight (+30) only when a verification step confirmed it; the
    // UNKNOWN state gets a much smaller, honest signal.
    if (websitePresence === WebsitePresence.VERIFIED_ABSENT) {
      breakdown.push(signal({
        code: "DIGITAL_NO_WEBSITE_VERIFIED",
        label: "Empresa sem site (ausência verificada)",
        category: "DIGITAL",
        value: 30
      }));
      return;
    }
    if (websitePresence === WebsitePresence.UNKNOWN || !website) {
      breakdown.push(signal({
        code: "DIGITAL_WEBSITE_UNKNOWN",
        label: "Nenhum site encontrado nas fontes consultadas",
        category: "DIGITAL",
        value: 12
      }));
      return;
    }
    if (!website.analysisAvailable) return;
    if (website.isDown) {
      breakdown.push(signal({
        code: "DIGITAL_WEBSITE_DOWN",
        label: "Site fora do ar",
        category: "DIGITAL",
        value: 25
      }));
      return;
    }

    const signals: Array<[boolean, SignalInput]> = [
      [!website.hasSsl, { code: "DIGITAL_NO_SSL", label: "Site sem SSL", category: "DIGITAL", value: 12 }],
      [!website.isResponsive, { code: "DIGITAL_NOT_RESPONSIVE", label: "Site não responsivo", category: "DIGITAL", value: 15 }],
      [website.isOutdated, { code: "DIGITAL_OUTDATED", label: "Site com aparência antiga", category: "DIGITAL", value: 12 }],
      [website.isVerySlow, { code: "DIGITAL_VERY_SLOW", label: "Site muito lento", category: "DIGITAL", value: 10 }],
      [!website.hasCta, { code: "DIGITAL_NO_CTA", label: "Site sem chamada para ação", category: "DIGITAL", value: 8 }],
      [!website.hasWhatsappOrForm, { code: "DIGITAL_NO_CONVERSION_CHANNEL", label: "Site sem WhatsApp ou formulário", category: "DIGITAL", value: 6 }],
      [website.seoScore < 40, { code: "DIGITAL_WEAK_SEO", label: "SEO muito fraco", category: "DIGITAL", value: 8 }]
    ];
    for (const [matches, item] of signals) if (matches) breakdown.push(signal(item));

    if (this.isModernAndStrong(website)) {
      breakdown.push(signal({
        code: "RISK_STRONG_WEBSITE",
        label: "Site moderno e bem estruturado",
        category: "RISK",
        value: -25
      }));
    }
  }

  private collectBusinessSignals(
    business: ScoringBusinessInput,
    breakdown: ScoreBreakdownItem[]
  ): void {
    const signals: Array<[boolean, SignalInput]> = [
      [business.rating !== null && business.rating > 4.5, { code: "REPUTATION_HIGH_RATING", label: "Nota acima de 4,5", category: "REPUTATION", value: 8 }],
      [(business.reviewsCount ?? 0) > 100, { code: "REPUTATION_100_REVIEWS", label: "Mais de 100 avaliações", category: "REPUTATION", value: 8 }],
      [(business.reviewsCount ?? 0) > 500, { code: "REPUTATION_500_REVIEWS", label: "Mais de 500 avaliações", category: "REPUTATION", value: 5 }],
      [business.businessStatus === BusinessStatus.OPERATIONAL, { code: "BUSINESS_OPERATIONAL", label: "Empresa ativa", category: "BUSINESS", value: 5 }],
      [business.hasPhone, { code: "CONTACT_PHONE", label: "Telefone disponível", category: "CONTACT", value: 3 }],
      [business.hasInstagram, { code: "CONTACT_INSTAGRAM", label: "Instagram disponível", category: "CONTACT", value: 4 }],
      [business.hasEmail, { code: "CONTACT_EMAIL", label: "Email disponível", category: "CONTACT", value: 3 }],
      [business.hasFullAddress, { code: "BUSINESS_FULL_ADDRESS", label: "Endereço completo", category: "BUSINESS", value: 2 }]
    ];
    for (const [matches, item] of signals) if (matches) breakdown.push(signal(item));
  }

  private collectRiskSignals(
    business: ScoringBusinessInput,
    websitePresence: WebsitePresenceValue,
    breakdown: ScoreBreakdownItem[]
  ): void {
    const hasAnyContact = business.hasPhone || business.hasWhatsapp || business.hasEmail;
    if (!hasAnyContact) {
      breakdown.push(signal({
        code: "RISK_NO_CONTACT",
        label: "Empresa sem canal de contato",
        category: "RISK",
        value: -8
      }));
    }

    const dataPoints = [
      business.hasPhone,
      business.hasEmail,
      business.hasInstagram,
      business.hasFullAddress,
      websitePresence === WebsitePresence.PRESENT,
      (business.reviewsCount ?? 0) > 0
    ].filter(Boolean).length;
    if (dataPoints <= 1) {
      breakdown.push(signal({
        code: "RISK_INSUFFICIENT_DATA",
        label: "Pouquíssimos dados disponíveis",
        category: "RISK",
        value: -10
      }));
    }
    if (business.isNationalFranchise) {
      breakdown.push(signal({
        code: "RISK_NATIONAL_FRANCHISE",
        label: "Franquia nacional com site corporativo",
        category: "RISK",
        value: -15
      }));
    }
  }

  /**
   * Business validation is SEPARATE from digital opportunity: phone,
   * address and social presence can validate that the business exists and
   * is reachable, but they can never prove it has no website. The full
   * bonus therefore requires VERIFIED_ABSENT; UNKNOWN gets a very reduced
   * bonus at most.
   */
  private collectValidationBonus(
    business: ScoringBusinessInput,
    websitePresence: WebsitePresenceValue,
    capabilities: PlacesProviderCapabilities,
    breakdown: ScoreBreakdownItem[]
  ): void {
    if (websitePresence === WebsitePresence.PRESENT) return;

    const reachable = business.hasPhone || business.hasWhatsapp || business.hasInstagram;
    if (!reachable) return;

    // Validation of the business itself (side A of the split):
    // - reputation when the provider offers ratings;
    // - a contactability proxy when it structurally cannot (OSM sources),
    //   so the record is not penalized for a field that never exists there.
    const reputationValidated =
      (business.rating ?? 0) >= 4.5 && (business.reviewsCount ?? 0) >= 100;

    // A validação por proxy precisa usar o que a FONTE oferece, não o que ela
    // estruturalmente não tem — é exatamente para isso que `capabilities`
    // existe.
    //
    // Exigir Instagram ou WhatsApp confirmado deixava o bônus trancado: a
    // Receita nunca preenche `whatsapp` (só telefone) e o Instagram aparece em
    // ~7% dos leads. O resultado medido foi 1.859 oportunidades empilhadas em
    // MEDIUM, com teto de 47 e prioridade alta pedindo 55.
    //
    // Quando a fonte confirma a SITUAÇÃO CADASTRAL — e a Receita é a melhor do
    // país nisso — "empresa ativa + telefone + endereço completo" já prova o
    // que o proxy precisa provar: o negócio existe, opera e é alcançável. Rede
    // social vira reforço, não requisito.
    const canalSocial = business.hasInstagram || business.hasWhatsapp;
    const registroOficialConfirma =
      capabilities.reliableBusinessStatus &&
      business.businessStatus === BusinessStatus.OPERATIONAL;

    const proxyValidated =
      !capabilities.ratings &&
      business.hasPhone &&
      business.hasFullAddress &&
      (canalSocial || registroOficialConfirma);

    if (!reputationValidated && !proxyValidated) return;

    if (websitePresence === WebsitePresence.VERIFIED_ABSENT) {
      breakdown.push(signal({
        code: "BUSINESS_VALIDATED_WITHOUT_WEBSITE",
        label: "Negócio validado sem site (ausência verificada)",
        category: "BUSINESS",
        value: 25,
        reason: "Negócio validado pelo público sem nenhuma presença web própria"
      }));
      return;
    }

    // UNKNOWN: the business is validated, but nothing proves it lacks a
    // site — only a small fraction of the old +25 applies.
    breakdown.push(signal({
      code: "BUSINESS_VALIDATED_PRESENCE_UNKNOWN",
      label: "Negócio validado, presença digital não confirmada",
      category: "BUSINESS",
      value: 8,
      reason: "Negócio validado e alcançável, sem presença digital confirmada nas fontes"
    }));
  }

  private isModernAndStrong(website: ScoringWebsiteInput): boolean {
    return (
      website.analysisAvailable &&
      website.hasSsl &&
      website.isResponsive &&
      !website.isOutdated &&
      !website.isVerySlow &&
      website.hasCta &&
      website.seoScore >= 70 &&
      website.performanceScore >= 70
    );
  }
}

export const opportunityScoringService = new OpportunityScoringService();
