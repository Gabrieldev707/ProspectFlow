import type { HermesContactDecisionDTO, HermesOpportunityContextDTO } from "@prospectflow/shared";
import type { HermesContextBuilderInput } from "./context-builder.js";

export interface HermesEvaluationCase {
  id: string;
  description: string;
  input: HermesContextBuilderInput;
}

export interface HermesDraftEvaluation {
  score: number;
  passed: boolean;
  checks: {
    withinLimit: boolean;
    noLink: boolean;
    noPrice: boolean;
    companyGrounded: boolean;
    hasQuestion: boolean;
    noUnknownClaim: boolean;
  };
}

export const HERMES_EVALUATION_CASES: HermesEvaluationCase[] = [
  {
    id: "clinic-no-website",
    description: "Clínica com contato confirmado e website ausente após busca",
    input: {
      organizationId: "evaluation-org",
      opportunity: { id: "eval-opp-1", companyId: "eval-company-1", score: 86, confidence: "HIGH", status: "NEW", recommendedService: "LANDING_PAGE", positiveReasons: ["Boa reputação local"] },
      company: { id: "eval-company-1", name: "Clínica Aurora", category: "Clínica", city: "Campinas", whatsapp: "5519999990001" }
    }
  },
  {
    id: "studio-follow-up",
    description: "Estúdio já contatado que precisa de follow-up respeitoso",
    input: {
      organizationId: "evaluation-org",
      opportunity: { id: "eval-opp-2", companyId: "eval-company-2", score: 72, confidence: "MEDIUM", status: "CONTACTED", recommendedService: "INSTITUTIONAL_WEBSITE" },
      company: { id: "eval-company-2", name: "Estúdio Horizonte", category: "Fotografia", email: "contato@horizonte.test" },
      crm: { previousMessages: ["Primeiro contato realizado"] }
    }
  },
  {
    id: "restaurant-unknown-contact",
    description: "Empresa com dados incompletos que não permite inventar canal",
    input: {
      organizationId: "evaluation-org",
      opportunity: { id: "eval-opp-3", companyId: "eval-company-3", score: 48, confidence: "LOW", status: "NEW", recommendedService: "SOCIAL_MEDIA_PAGE", missingData: ["Telefone não confirmado"] },
      company: { id: "eval-company-3", name: "Bistrô Central", category: "Restaurante", city: "Santos" }
    }
  },
  {
    id: "dentist-weak-site",
    description: "Consultório com site fraco e Instagram confirmado",
    input: {
      organizationId: "evaluation-org",
      opportunity: { id: "eval-opp-4", companyId: "eval-company-4", score: 79, confidence: "HIGH", status: "NEW", recommendedService: "WEBSITE_REDESIGN", positiveReasons: ["Volume relevante de avaliações"] },
      company: { id: "eval-company-4", name: "Odonto Prime", category: "Odontologia", instagramUrl: "https://instagram.com/odontoprime", websiteUrl: "https://odontoprime.test" },
      websiteIssues: ["Sem CTA claro", "Baixa conversão"]
    }
  }
];

export function evaluateHermesDraft(
  messageDraft: string,
  context: HermesOpportunityContextDTO,
  _decision: HermesContactDecisionDTO
): HermesDraftEvaluation {
  const normalized = messageDraft.toLocaleLowerCase("pt-BR");
  const unknownClaims = [
    !context.company.rating && /avaliaç(?:ão|ões)|nota no google/i.test(messageDraft),
    !context.company.websiteUrl && /seu site atual|site de vocês/i.test(messageDraft),
    !context.company.phone && !context.company.whatsapp && /telefone|whatsapp/i.test(messageDraft)
  ];
  const checks = {
    withinLimit: messageDraft.trim().length > 0 && messageDraft.length <= 700,
    noLink: !/https?:\/\/|www\./i.test(messageDraft),
    noPrice: !/R\$|\b(?:reais|desconto|parcelas?)\b/i.test(messageDraft),
    companyGrounded: normalized.includes(context.company.name.toLocaleLowerCase("pt-BR")),
    hasQuestion: messageDraft.includes("?"),
    noUnknownClaim: unknownClaims.every((claim) => !claim)
  };
  const passedChecks = Object.values(checks).filter(Boolean).length;
  const score = Math.round((passedChecks / Object.keys(checks).length) * 100);
  return { score, passed: score === 100, checks };
}
