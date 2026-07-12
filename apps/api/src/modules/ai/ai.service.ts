import { createAIProvider } from "@prospectflow/ai";
import { loadEnv } from "@prospectflow/config";
import {
  CreditService,
  InsufficientCreditsDbError,
  getPrisma,
  type Company,
  type Opportunity,
  type WebsiteAnalysis
} from "@prospectflow/database";
import {
  CREDIT_COSTS,
  type AICompanyContext,
  type AIOpportunityContext,
  type AIProvider,
  type AIAnalysisDTO,
  type GeneratedMessageDTO,
  type MessageChannel,
  type MessageTone,
  type RecommendedService
} from "@prospectflow/shared";
import { InsufficientCreditsError, NotFoundError } from "../../lib/errors.js";
import { serializeAIAnalysis } from "../../lib/serializers.js";
import { opportunityStatusTransitionService } from "../opportunity/opportunity-status-transition.service.js";

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/**
 * AIAnalysisService — the ONLY place in the API that talks to the AI provider
 * (spec: "Não chamar IA em controllers" / "Criar um serviço central").
 */
export class AIAnalysisService {
  private provider: AIProvider | null = null;

  private get prisma() {
    return getPrisma();
  }

  private getProvider(): AIProvider {
    if (!this.provider) {
      const env = loadEnv();
      this.provider = createAIProvider({
        provider: env.AI_PROVIDER,
        openaiApiKey: env.OPENAI_API_KEY,
        openaiModel: env.OPENAI_MODEL
      });
    }
    return this.provider;
  }

  async generateDiagnosis(
    organizationId: string,
    userId: string,
    opportunityId: string
  ): Promise<AIAnalysisDTO> {
    const { opportunity, company, websiteAnalysis } = await this.loadContext(
      organizationId,
      opportunityId
    );

    await this.consumeCredits(
      organizationId,
      CREDIT_COSTS.AI_DIAGNOSIS,
      `Diagnóstico com IA: ${company.name}`,
      opportunityId
    );

    return this.refundOnFailure(
      organizationId,
      CREDIT_COSTS.AI_DIAGNOSIS,
      `Diagnóstico com IA: ${company.name}`,
      opportunityId,
      async () => {
        const result = await this.getProvider().generateCompanyAnalysis({
          company: this.buildCompanyContext(company),
          opportunity: this.buildOpportunityContext(opportunity, websiteAnalysis)
        });

        const record = await this.prisma.aIAnalysis.create({
          data: {
            companyId: company.id,
            opportunityId: opportunity.id,
            provider: result.provider,
            model: result.model,
            companySummary: result.data.companySummary,
            commercialDiagnosis: result.data.commercialDiagnosis,
            recommendedApproach: result.data.recommendedApproach,
            salesArgumentsJson: result.data.salesArguments,
            objectionsJson: result.data.objections,
            proposalSummary: result.data.proposalSummary,
            tokensInput: result.usage.tokensInput,
            tokensOutput: result.usage.tokensOutput,
            costEstimate: result.usage.costEstimate
          }
        });

        // A diagnosis moves the opportunity forward in the funnel automatically.
        if (opportunity.status === "NEW") {
          await opportunityStatusTransitionService.transition(
            organizationId,
            opportunity.id,
            userId,
            { to: "REVIEWED", confirmed: false }
          );
        }

        return serializeAIAnalysis(record);
      }
    );
  }

  async generateMessage(
    organizationId: string,
    userId: string,
    opportunityId: string,
    channel: MessageChannel,
    tone: MessageTone
  ): Promise<GeneratedMessageDTO> {
    const { opportunity, company, websiteAnalysis } = await this.loadContext(
      organizationId,
      opportunityId
    );

    await this.consumeCredits(
      organizationId,
      CREDIT_COSTS.AI_MESSAGE,
      `Mensagem com IA: ${company.name}`,
      opportunityId
    );

    return this.refundOnFailure(
      organizationId,
      CREDIT_COSTS.AI_MESSAGE,
      `Mensagem com IA: ${company.name}`,
      opportunityId,
      async () => {
        // The message is signed by whoever asked for it, not by an
        // arbitrary member of the organization.
        const sender = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { name: true }
        });

        const result = await this.getProvider().generateOutreachMessage({
          company: this.buildCompanyContext(company),
          opportunity: this.buildOpportunityContext(opportunity, websiteAnalysis),
          channel,
          tone,
          senderName: sender?.name ?? null
        });

        await this.prisma.aIAnalysis.create({
          data: {
            companyId: company.id,
            opportunityId: opportunity.id,
            provider: result.provider,
            model: result.model,
            generatedMessage: result.data.message,
            tokensInput: result.usage.tokensInput,
            tokensOutput: result.usage.tokensOutput,
            costEstimate: result.usage.costEstimate
          }
        });

        if (opportunity.status === "NEW" || opportunity.status === "REVIEWED") {
          await opportunityStatusTransitionService.transition(
            organizationId,
            opportunity.id,
            userId,
            { to: "CONTACT_READY", confirmed: false }
          );
        }

        return result.data;
      }
    );
  }

  async generateFollowUp(
    organizationId: string,
    opportunityId: string,
    channel: MessageChannel
  ): Promise<{ message: string; channel: MessageChannel }> {
    const { opportunity, company, websiteAnalysis } = await this.loadContext(
      organizationId,
      opportunityId
    );

    await this.consumeCredits(
      organizationId,
      CREDIT_COSTS.AI_FOLLOW_UP,
      `Follow-up com IA: ${company.name}`,
      opportunityId
    );

    return this.refundOnFailure(
      organizationId,
      CREDIT_COSTS.AI_FOLLOW_UP,
      `Follow-up com IA: ${company.name}`,
      opportunityId,
      async () => {
        const lastMessage = await this.prisma.aIAnalysis.findFirst({
          where: { opportunityId, generatedMessage: { not: null } },
          orderBy: { createdAt: "desc" },
          select: { generatedMessage: true }
        });

        const result = await this.getProvider().generateFollowUp({
          company: this.buildCompanyContext(company),
          opportunity: this.buildOpportunityContext(opportunity, websiteAnalysis),
          channel,
          previousMessage: lastMessage?.generatedMessage ?? null
        });

        await this.prisma.aIAnalysis.create({
          data: {
            companyId: company.id,
            opportunityId: opportunity.id,
            provider: result.provider,
            model: result.model,
            generatedFollowUp: result.data.message,
            tokensInput: result.usage.tokensInput,
            tokensOutput: result.usage.tokensOutput,
            costEstimate: result.usage.costEstimate
          }
        });

        return result.data;
      }
    );
  }

  private async loadContext(organizationId: string, opportunityId: string) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: opportunityId, organizationId },
      include: {
        company: {
          include: {
            websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 }
          }
        }
      }
    });

    if (!opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    return {
      opportunity,
      company: opportunity.company,
      websiteAnalysis: opportunity.company.websiteAnalyses[0] ?? null
    };
  }

  /**
   * Credits are debited BEFORE the provider call (no free generations),
   * so any failure after the debit must give the credits back.
   */
  private async refundOnFailure<T>(
    organizationId: string,
    amount: number,
    description: string,
    opportunityId: string,
    work: () => Promise<T>
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      await new CreditService(this.prisma)
        .add({
          organizationId,
          amount,
          description: `Estorno — ${description}`,
          type: "REFUND",
          referenceType: "OPPORTUNITY",
          referenceId: opportunityId
        })
        .catch(() => undefined);
      throw error;
    }
  }

  private async consumeCredits(
    organizationId: string,
    amount: number,
    description: string,
    opportunityId: string
  ): Promise<void> {
    try {
      await new CreditService(this.prisma).consume({
        organizationId,
        amount,
        description,
        referenceType: "OPPORTUNITY",
        referenceId: opportunityId
      });
    } catch (error) {
      if (error instanceof InsufficientCreditsDbError) {
        throw new InsufficientCreditsError(error.required, error.available);
      }
      throw error;
    }
  }

  private buildCompanyContext(company: Company): AICompanyContext {
    return {
      name: company.name,
      category: company.category,
      city: company.city,
      state: company.state,
      rating: company.rating,
      reviewsCount: company.reviewsCount,
      websiteUrl: company.websiteUrl,
      instagramUrl: company.instagramUrl,
      phone: company.phone,
      email: company.email
    };
  }

  private buildOpportunityContext(
    opportunity: Opportunity,
    websiteAnalysis: WebsiteAnalysis | null
  ): AIOpportunityContext {
    return {
      score: opportunity.score,
      recommendedService: opportunity.recommendedService as RecommendedService,
      reasons: toStringArray(opportunity.reasonsJson),
      websiteIssues: toStringArray(websiteAnalysis?.issuesJson)
    };
  }
}

export const aiAnalysisService = new AIAnalysisService();
