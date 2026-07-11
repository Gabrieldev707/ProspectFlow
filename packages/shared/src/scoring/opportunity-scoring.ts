import { PRIORITY_THRESHOLDS } from "../constants.js";
import {
  BusinessStatus,
  ConfidenceLevel,
  OpportunityPriority,
  type ConfidenceLevel as ConfidenceLevelValue
} from "../enums.js";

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
  exists: boolean;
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
  website: ScoringWebsiteInput | null;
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

export class OpportunityScoringService {
  score(input: ScoringInput): ScoringResult {
    const { business, website } = input;
    const missingInformation = this.collectMissingInformation(business, website);

    if (business.businessStatus === BusinessStatus.CLOSED_PERMANENTLY) {
      const breakdown = [
        signal({
          code: "BUSINESS_CLOSED_PERMANENTLY",
          label: "Empresa permanentemente fechada",
          category: "RISK",
          value: -100
        })
      ];
      return this.result(0, breakdown, missingInformation);
    }

    const breakdown: ScoreBreakdownItem[] = [];
    this.collectWebsiteSignals(website, breakdown);
    this.collectBusinessSignals(business, breakdown);
    this.collectRiskSignals(business, website, breakdown);
    this.collectNoWebsiteBonus(business, website, breakdown);

    const raw = breakdown.reduce((sum, item) => sum + item.value, 0);
    return this.result(
      Math.max(0, Math.min(100, Math.round(raw))),
      breakdown,
      missingInformation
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
    missingInformation: string[]
  ): ScoringResult {
    const positivePoints = breakdown
      .filter((item) => item.value > 0)
      .reduce((sum, item) => sum + item.value, 0);
    const negativePoints = breakdown
      .filter((item) => item.value < 0)
      .reduce((sum, item) => sum + item.value, 0);
    const confidence = this.confidenceFor(missingInformation.length);

    return {
      score,
      priority: this.priorityFor(score),
      breakdown,
      positivePoints,
      negativePoints,
      confidence,
      confidenceReason: this.confidenceReason(confidence, missingInformation),
      missingInformation,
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
    website: ScoringWebsiteInput | null
  ): string[] {
    const missing: string[] = [];
    if (business.rating === null) missing.push("nota");
    if (business.reviewsCount === null) missing.push("quantidade de avaliações");
    if (business.businessStatus === null) missing.push("status do negócio");
    if (!business.hasPhone && !business.hasWhatsapp && !business.hasEmail) {
      missing.push("canal de contato");
    }
    if (!business.hasInstagram) missing.push("Instagram");
    if (!business.hasFullAddress) missing.push("endereço completo");
    if (website?.exists && !website.analysisAvailable) missing.push("análise do site");
    return missing;
  }

  private collectWebsiteSignals(
    website: ScoringWebsiteInput | null,
    breakdown: ScoreBreakdownItem[]
  ): void {
    if (!website || !website.exists) {
      breakdown.push(signal({
        code: "DIGITAL_NO_WEBSITE",
        label: "Empresa sem site",
        category: "DIGITAL",
        value: 30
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
    website: ScoringWebsiteInput | null,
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
      website?.exists ?? false,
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

  private collectNoWebsiteBonus(
    business: ScoringBusinessInput,
    website: ScoringWebsiteInput | null,
    breakdown: ScoreBreakdownItem[]
  ): void {
    if (website?.exists) return;
    const strongReputation =
      (business.rating ?? 0) >= 4.5 && (business.reviewsCount ?? 0) >= 100;
    const reachable = business.hasPhone || business.hasWhatsapp || business.hasInstagram;
    if (strongReputation && reachable) {
      breakdown.push(signal({
        code: "BUSINESS_VALIDATED_WITHOUT_WEBSITE",
        label: "Negócio validado pelo público sem presença web própria",
        category: "BUSINESS",
        value: 25,
        reason: "Negócio validado pelo público sem nenhuma presença web própria"
      }));
    }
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
