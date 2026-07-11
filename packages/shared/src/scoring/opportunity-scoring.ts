import { PRIORITY_THRESHOLDS } from "../constants.js";
import { BusinessStatus, OpportunityPriority } from "../enums.js";

/**
 * Normalized input for the scoring engine.
 * Callers (worker jobs) map Company + WebsiteAnalysis rows into this shape.
 */
export interface ScoringBusinessInput {
  rating: number | null;
  reviewsCount: number | null;
  businessStatus: BusinessStatus | null;
  hasPhone: boolean;
  hasWhatsapp: boolean;
  hasInstagram: boolean;
  hasEmail: boolean;
  hasFullAddress: boolean;
  /** National franchise backed by a corporate website (spec: -15). */
  isNationalFranchise: boolean;
}

export interface ScoringWebsiteInput {
  exists: boolean;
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
  reasons: string[];
  risks: string[];
}

interface Signal {
  points: number;
  reason: string;
}

/**
 * OpportunityScoringService — pure, deterministic scoring (0..100).
 *
 * Central rule (spec section 10): companies WITHOUT a website but with a
 * strong commercial presence must rank at the top. The base weights alone do
 * not reach the ~90 target of the spec example, so a dedicated bonus is
 * applied when "no website" combines with strong validation signals.
 */
export class OpportunityScoringService {
  score(input: ScoringInput): ScoringResult {
    const { business, website } = input;

    // Permanently closed businesses are not opportunities at all.
    if (business.businessStatus === BusinessStatus.CLOSED_PERMANENTLY) {
      return {
        score: 0,
        priority: OpportunityPriority.LOW,
        reasons: [],
        risks: ["Empresa permanentemente fechada"]
      };
    }

    const positives: Signal[] = [];
    const negatives: Signal[] = [];

    this.collectWebsiteSignals(website, positives, negatives);
    this.collectBusinessSignals(business, positives);
    this.collectRiskSignals(business, website, negatives);
    this.collectNoWebsiteBonus(business, website, positives);

    const raw =
      positives.reduce((sum, signal) => sum + signal.points, 0) +
      negatives.reduce((sum, signal) => sum + signal.points, 0);

    const score = Math.max(0, Math.min(100, Math.round(raw)));

    return {
      score,
      priority: this.priorityFor(score),
      reasons: positives.map((signal) => signal.reason),
      risks: negatives.map((signal) => signal.reason)
    };
  }

  priorityFor(score: number): OpportunityPriority {
    if (score >= PRIORITY_THRESHOLDS.VERY_HIGH) return OpportunityPriority.VERY_HIGH;
    if (score >= PRIORITY_THRESHOLDS.HIGH) return OpportunityPriority.HIGH;
    if (score >= PRIORITY_THRESHOLDS.MEDIUM) return OpportunityPriority.MEDIUM;
    return OpportunityPriority.LOW;
  }

  private collectWebsiteSignals(
    website: ScoringWebsiteInput | null,
    positives: Signal[],
    negatives: Signal[]
  ): void {
    if (!website || !website.exists) {
      positives.push({ points: 30, reason: "Empresa sem site" });
      return;
    }

    if (website.isDown) {
      positives.push({ points: 25, reason: "Site fora do ar" });
      // A dead site cannot be inspected further; remaining signals are unknown.
      return;
    }

    if (!website.hasSsl) {
      positives.push({ points: 12, reason: "Site sem SSL" });
    }
    if (!website.isResponsive) {
      positives.push({ points: 15, reason: "Site não responsivo" });
    }
    if (website.isOutdated) {
      positives.push({ points: 12, reason: "Site com aparência antiga" });
    }
    if (website.isVerySlow) {
      positives.push({ points: 10, reason: "Site muito lento" });
    }
    if (!website.hasCta) {
      positives.push({ points: 8, reason: "Site sem chamada para ação" });
    }
    if (!website.hasWhatsappOrForm) {
      positives.push({ points: 6, reason: "Site sem WhatsApp ou formulário" });
    }
    if (website.seoScore < 40) {
      positives.push({ points: 8, reason: "SEO muito fraco" });
    }

    if (this.isModernAndStrong(website)) {
      negatives.push({ points: -25, reason: "Site moderno e bem estruturado" });
    }
  }

  private collectBusinessSignals(
    business: ScoringBusinessInput,
    positives: Signal[]
  ): void {
    if (business.rating !== null && business.rating > 4.5) {
      positives.push({ points: 8, reason: "Nota acima de 4.5" });
    }
    const reviews = business.reviewsCount ?? 0;
    if (reviews > 100) {
      positives.push({ points: 8, reason: "Mais de 100 avaliações" });
    }
    if (reviews > 500) {
      positives.push({ points: 5, reason: "Mais de 500 avaliações" });
    }
    if (business.businessStatus === BusinessStatus.OPERATIONAL) {
      positives.push({ points: 5, reason: "Empresa ativa" });
    }
    if (business.hasPhone) {
      positives.push({ points: 3, reason: "Telefone disponível" });
    }
    if (business.hasInstagram) {
      positives.push({ points: 4, reason: "Instagram disponível" });
    }
    if (business.hasEmail) {
      positives.push({ points: 3, reason: "Email disponível" });
    }
    if (business.hasFullAddress) {
      positives.push({ points: 2, reason: "Endereço completo" });
    }
  }

  private collectRiskSignals(
    business: ScoringBusinessInput,
    website: ScoringWebsiteInput | null,
    negatives: Signal[]
  ): void {
    const hasAnyContact =
      business.hasPhone || business.hasWhatsapp || business.hasEmail;

    if (!hasAnyContact) {
      negatives.push({ points: -8, reason: "Empresa sem canal de contato" });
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
      negatives.push({ points: -10, reason: "Pouquíssimos dados disponíveis" });
    }

    if (business.isNationalFranchise) {
      negatives.push({
        points: -15,
        reason: "Franquia nacional com site corporativo"
      });
    }
  }

  /**
   * Central rule: no website + strong commercial validation => near the top.
   * Example from the spec (no site, 4.8 rating, 320 reviews, Instagram,
   * phone, open) must land around ~90 points.
   */
  private collectNoWebsiteBonus(
    business: ScoringBusinessInput,
    website: ScoringWebsiteInput | null,
    positives: Signal[]
  ): void {
    const hasWebsite = website?.exists ?? false;
    if (hasWebsite) return;

    const strongReputation =
      (business.rating ?? 0) >= 4.5 && (business.reviewsCount ?? 0) >= 100;
    const reachable =
      business.hasPhone || business.hasWhatsapp || business.hasInstagram;

    if (strongReputation && reachable) {
      positives.push({
        points: 25,
        reason: "Negócio validado pelo público sem nenhuma presença web própria"
      });
    }
  }

  private isModernAndStrong(website: ScoringWebsiteInput): boolean {
    return (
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