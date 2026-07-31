import { getPrisma, type Prisma } from "@prospectflow/database";
import {
  DEFAULT_PRICING_POLICY,
  OPPORTUNITY_STATUS_LABELS,
  OpportunityStatus,
  quotePrice,
  type ProposalStatus,
  type CreateProposalInput,
  type CreateProposalItemInput,
  type ListProposalsQuery,
  type PaginatedDTO,
  type ProposalDTO,
  type ProposalListItemDTO,
  type RecommendedService,
  type RegenerateSectionInput,
  type RejectProposalInput,
  type ReorderProposalItemsInput,
  type ScopeSuggestionDTO,
  type UpdateProposalInput,
  type UpdateProposalItemInput
} from "@prospectflow/shared";
import { ConflictError, NotFoundError, ValidationError } from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import {
  CONTENT_MODEL,
  CONTENT_PROVIDER,
  proposalContentService,
  type ProposalContentContext
} from "./proposal-content.service.js";
import { nextProposalNumber } from "./proposal-numbering.js";
import { proposalPricingService } from "./proposal-pricing.service.js";
import {
  DELETABLE_STATUSES,
  EDITABLE_STATUSES,
  canTransition,
  transitionTarget,
  type ProposalAction
} from "./proposal-transitions.js";
import { serializeProposal, serializeProposalListItem } from "./proposal.serializer.js";
import { getScopeSuggestion } from "./scope-templates.js";

const DEFAULT_VALIDITY_DAYS = 15;

const FULL_INCLUDE = {
  company: true,
  items: true,
  timeline: true,
  events: {
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" as const },
    take: 30
  }
} satisfies Prisma.ProposalInclude;

export class ProposalService {
  private get prisma() {
    return getPrisma();
  }

  // -------------------------------------------------------------------------
  // CRUD
  // -------------------------------------------------------------------------

  async create(
    organizationId: string,
    userId: string,
    input: CreateProposalInput
  ): Promise<ProposalDTO> {
    const company = await this.prisma.company.findFirst({
      where: { id: input.companyId, organizationId }
    });
    if (!company) {
      throw new NotFoundError("Empresa");
    }

    // Link the company's opportunity automatically when none is given.
    const opportunity = input.opportunityId
      ? await this.prisma.opportunity.findFirst({
          where: { id: input.opportunityId, organizationId, companyId: company.id }
        })
      : await this.prisma.opportunity.findFirst({
          where: { organizationId, companyId: company.id }
        });

    if (input.opportunityId && !opportunity) {
      throw new NotFoundError("Oportunidade");
    }

    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + DEFAULT_VALIDITY_DAYS);

    const created = await this.prisma.$transaction(async (tx) => {
      const number = await nextProposalNumber(tx, organizationId);

      const proposal = await tx.proposal.create({
        data: {
          organizationId,
          companyId: company.id,
          opportunityId: opportunity?.id ?? null,
          createdById: userId,
          number,
          title: input.title,
          status: "DRAFT",
          recommendedService: (opportunity?.recommendedService ??
            "UNKNOWN") as RecommendedService,
          selectedService: input.selectedService,
          validUntil
        }
      });

      await tx.proposalEvent.create({
        data: {
          proposalId: proposal.id,
          userId,
          type: "CREATED",
          toStatus: "DRAFT",
          description: `Proposta ${number} criada`
        }
      });

      return proposal;
    });

    if (opportunity) {
      await this.prisma.cRMActivity.create({
        data: {
          organizationId,
          opportunityId: opportunity.id,
          userId,
          type: "PROPOSAL",
          title: `Proposta ${created.number} criada`,
          metadataJson: { proposalId: created.id }
        }
      });
    }

    return this.getById(organizationId, created.id);
  }

  async list(
    organizationId: string,
    query: ListProposalsQuery
  ): Promise<PaginatedDTO<ProposalListItemDTO>> {
    const where: Prisma.ProposalWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.companyId ? { companyId: query.companyId } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { number: { contains: query.search, mode: "insensitive" } },
              { company: { name: { contains: query.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.proposal.findMany({
        where,
        include: { company: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.proposal.count({ where })
    ]);

    return paginate(
      rows.map(serializeProposalListItem),
      total,
      query.page,
      query.perPage
    );
  }

  async getById(organizationId: string, proposalId: string): Promise<ProposalDTO> {
    const proposal = await this.prisma.proposal.findFirst({
      where: { id: proposalId, organizationId },
      include: FULL_INCLUDE
    });
    if (!proposal) {
      throw new NotFoundError("Proposta");
    }
    return serializeProposal(proposal);
  }

  async update(
    organizationId: string,
    userId: string,
    proposalId: string,
    input: UpdateProposalInput
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);

    // Internal notes and validity can always be adjusted; everything else
    // requires an editable status.
    const structuralKeys = Object.keys(input).filter(
      (key) => !["internalNotes", "validUntil"].includes(key)
    );
    if (structuralKeys.length > 0) {
      this.assertEditable(proposal.status);
    }

    await this.prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.selectedService !== undefined
          ? { selectedService: input.selectedService }
          : {}),
        ...(input.discountValue !== undefined
          ? { discountValue: input.discountValue }
          : {}),
        ...(input.upfrontPercentage !== undefined
          ? { upfrontPercentage: input.upfrontPercentage }
          : {}),
        ...(input.installmentCount !== undefined
          ? { installmentCount: input.installmentCount }
          : {}),
        ...(input.maintenanceValue !== undefined
          ? { maintenanceValue: input.maintenanceValue }
          : {}),
        ...(input.deliveryDays !== undefined ? { deliveryDays: input.deliveryDays } : {}),
        ...(input.validUntil !== undefined ? { validUntil: input.validUntil } : {}),
        ...(input.executiveSummary !== undefined
          ? { executiveSummary: input.executiveSummary }
          : {}),
        ...(input.diagnosis !== undefined ? { diagnosis: input.diagnosis } : {}),
        ...(input.recommendedSolution !== undefined
          ? { recommendedSolution: input.recommendedSolution }
          : {}),
        ...(input.assumptions !== undefined
          ? { assumptionsJson: input.assumptions }
          : {}),
        ...(input.exclusions !== undefined ? { exclusionsJson: input.exclusions } : {}),
        ...(input.nextSteps !== undefined ? { nextStepsJson: input.nextSteps } : {}),
        ...(input.terms !== undefined ? { terms: input.terms } : {}),
        ...(input.internalNotes !== undefined
          ? { internalNotes: input.internalNotes }
          : {})
      }
    });

    await this.recomputePricing(proposal.id);
    return this.getById(organizationId, proposal.id);
  }

  async delete(organizationId: string, proposalId: string): Promise<void> {
    const proposal = await this.findOwned(organizationId, proposalId);
    if (!DELETABLE_STATUSES.includes(proposal.status as ProposalStatus)) {
      throw new ConflictError(
        "Apenas propostas em rascunho ou canceladas podem ser excluídas"
      );
    }
    await this.prisma.proposal.delete({ where: { id: proposal.id } });
  }

  // -------------------------------------------------------------------------
  // Items
  // -------------------------------------------------------------------------

  async addItem(
    organizationId: string,
    proposalId: string,
    input: CreateProposalItemInput
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const lastPosition = await this.prisma.proposalItem.aggregate({
      where: { proposalId: proposal.id },
      _max: { position: true }
    });

    await this.prisma.proposalItem.create({
      data: {
        proposalId: proposal.id,
        type: input.type,
        name: input.name,
        description: input.description ?? null,
        quantity: input.quantity,
        unitPrice: input.unitPrice,
        total: proposalPricingService.itemTotal(input.quantity, input.unitPrice),
        included: input.included,
        position: (lastPosition._max.position ?? 0) + 1
      }
    });

    await this.recomputePricing(proposal.id);
    return this.getById(organizationId, proposal.id);
  }

  async updateItem(
    organizationId: string,
    proposalId: string,
    itemId: string,
    input: UpdateProposalItemInput
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const item = await this.prisma.proposalItem.findFirst({
      where: { id: itemId, proposalId: proposal.id }
    });
    if (!item) {
      throw new NotFoundError("Item da proposta");
    }

    const quantity = input.quantity ?? Number(item.quantity.toString());
    const unitPrice = input.unitPrice ?? Number(item.unitPrice.toString());

    await this.prisma.proposalItem.update({
      where: { id: item.id },
      data: {
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.included !== undefined ? { included: input.included } : {}),
        quantity,
        unitPrice,
        total: proposalPricingService.itemTotal(quantity, unitPrice)
      }
    });

    await this.recomputePricing(proposal.id);
    return this.getById(organizationId, proposal.id);
  }

  async deleteItem(
    organizationId: string,
    proposalId: string,
    itemId: string
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const item = await this.prisma.proposalItem.findFirst({
      where: { id: itemId, proposalId: proposal.id },
      select: { id: true }
    });
    if (!item) {
      throw new NotFoundError("Item da proposta");
    }

    await this.prisma.proposalItem.delete({ where: { id: item.id } });
    await this.recomputePricing(proposal.id);
    return this.getById(organizationId, proposal.id);
  }

  async reorderItems(
    organizationId: string,
    proposalId: string,
    input: ReorderProposalItemsInput
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const items = await this.prisma.proposalItem.findMany({
      where: { proposalId: proposal.id },
      select: { id: true }
    });
    const known = new Set(items.map((item) => item.id));
    if (
      input.itemIds.length !== known.size ||
      input.itemIds.some((id) => !known.has(id))
    ) {
      throw new ValidationError("A lista de itens não corresponde à proposta");
    }

    await this.prisma.$transaction(
      input.itemIds.map((id, index) =>
        this.prisma.proposalItem.update({
          where: { id },
          data: { position: index + 1 }
        })
      )
    );

    return this.getById(organizationId, proposal.id);
  }

  // -------------------------------------------------------------------------
  // Sistema: scope and content generation (templates — no AI)
  // -------------------------------------------------------------------------

  async generateScope(
    organizationId: string,
    userId: string,
    proposalId: string,
    apply: boolean
  ): Promise<ScopeSuggestionDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    // O segmento vem do CNAE oficial da Receita, nao de palpite sobre o nome.
    const company = await this.prisma.company.findFirst({
      where: { id: proposal.companyId, organizationId },
      select: { category: true }
    });
    const suggestion = getScopeSuggestion(
      proposal.selectedService as RecommendedService,
      company?.category ?? null
    );

    if (!apply) {
      return suggestion;
    }

    this.assertEditable(proposal.status);

    // O preço continua sendo do operador — o que muda é o ponto de partida.
    //
    // Antes, todo item nascia em zero e a proposta saía com "Investimento total
    // R$ 0,00" até alguém digitar valor por valor. O catálogo já tem a âncora
    // (`targetPrice`) e o piso (custo/hora × horas × margem), e o Hermes já
    // usava essa mesma conta na abordagem — mas a proposta ignorava.
    //
    // Agora o pacote entra como UMA linha precificada pela âncora do catálogo,
    // e os entregáveis continuam listados a zero: eles são o QUE ESTÁ INCLUSO,
    // não itens vendidos avulso. Precificar página por página convidaria o
    // cliente a remover páginas para baixar o preço.
    //
    // Serviço não vendido ou que exige revisão manual não recebe âncora: nesse
    // caso o zero é a resposta honesta, e o operador precifica.
    const policy = DEFAULT_PRICING_POLICY;
    const quote = quotePrice(proposal.selectedService);
    const anchor = quote.sold && !quote.requiresManualReview ? quote.suggested : 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.proposalItem.deleteMany({ where: { proposalId: proposal.id } });
      await tx.proposalTimelineItem.deleteMany({ where: { proposalId: proposal.id } });

      await tx.proposalItem.createMany({
        data: [
          {
            proposalId: proposal.id,
            type: "SERVICE" as const,
            name: quote.serviceLabel,
            description: "Pacote fechado — os itens abaixo estão inclusos.",
            quantity: 1,
            unitPrice: anchor,
            total: anchor,
            included: true,
            position: 1
          },
          ...suggestion.items.map((item, index) => ({
            proposalId: proposal.id,
            type: item.type,
            name: item.name,
            description: item.description,
            quantity: 1,
            unitPrice: 0,
            total: 0,
            included: item.type !== "OPTIONAL",
            position: index + 2
          }))
        ]
      });

      await tx.proposalTimelineItem.createMany({
        data: suggestion.timeline.map((phase, index) => ({
          proposalId: proposal.id,
          phase: phase.phase,
          description: phase.description,
          estimatedDays: phase.estimatedDays,
          position: index + 1
        }))
      });

      // Condicoes comerciais vindas da politica de preco.
      //
      // Sem elas a proposta terminava no valor total e nada mais: o cliente
      // lia "R$ 2.800,00" e perguntava no WhatsApp quando fica pronto e como
      // paga — jogando fora a ancoragem que a proposta deveria ter feito.
      //
      // O prazo sai da soma do cronograma que acabou de ser gravado, entao
      // acompanha o escopo em vez de ser um numero solto.
      const prazo = suggestion.timeline.reduce(
        (soma, fase) => soma + (fase.estimatedDays ?? 0),
        0
      );
      const entrada = anchor * (policy.upfrontPercentage / 100);
      const saldo = anchor - entrada;

      await tx.proposal.update({
        where: { id: proposal.id },
        data: {
          deliveryDays: prazo > 0 ? prazo : null,
          // Servico sem ancora (revisao manual) nao recebe condicao de
          // pagamento: parcelar um valor que ainda nao existe seria ficcao.
          upfrontPercentage: anchor > 0 ? policy.upfrontPercentage : null,
          installmentCount: anchor > 0 ? policy.maxInstallments : null,
          installmentValue: anchor > 0 ? saldo / policy.maxInstallments : null,
          maintenanceValue:
            anchor > 0 ? policy.maintenanceMonthly + policy.hostingMonthly : null
        }
      });

      await tx.proposalEvent.create({
        data: {
          proposalId: proposal.id,
          userId,
          type: "SCOPE_APPLIED",
          description: `Escopo sugerido aplicado (${suggestion.items.length} itens)`
        }
      });
    });

    await this.recomputePricing(proposal.id);
    return suggestion;
  }

  async generateContent(
    organizationId: string,
    userId: string,
    proposalId: string
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const context = await this.buildContentContext(organizationId, proposal);
    const content = proposalContentService.generate(context);

    await this.prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        executiveSummary: content.executiveSummary,
        diagnosis: content.diagnosis,
        recommendedSolution: content.recommendedSolution,
        assumptionsJson: content.assumptions,
        exclusionsJson: content.exclusions,
        nextStepsJson: content.nextSteps,
        terms: content.terms,
        aiProvider: CONTENT_PROVIDER,
        aiModel: CONTENT_MODEL,
        aiGeneratedAt: new Date()
      }
    });

    await this.prisma.proposalEvent.create({
      data: {
        proposalId: proposal.id,
        userId,
        type: "CONTENT_GENERATED",
        description: "Conteúdo gerado pelo sistema de templates"
      }
    });

    return this.getById(organizationId, proposal.id);
  }

  async regenerateSection(
    organizationId: string,
    userId: string,
    proposalId: string,
    input: RegenerateSectionInput
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    this.assertEditable(proposal.status);

    const context = await this.buildContentContext(organizationId, proposal);
    const value = proposalContentService.generateSection(context, input.section);

    const fieldMap: Record<RegenerateSectionInput["section"], Prisma.ProposalUpdateInput> = {
      executiveSummary: { executiveSummary: value as string },
      diagnosis: { diagnosis: value as string },
      recommendedSolution: { recommendedSolution: value as string },
      assumptions: { assumptionsJson: value as string[] },
      exclusions: { exclusionsJson: value as string[] },
      nextSteps: { nextStepsJson: value as string[] },
      terms: { terms: value as string }
    };

    await this.prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        ...fieldMap[input.section],
        aiProvider: CONTENT_PROVIDER,
        aiModel: CONTENT_MODEL,
        aiGeneratedAt: new Date()
      }
    });

    await this.prisma.proposalEvent.create({
      data: {
        proposalId: proposal.id,
        userId,
        type: "SECTION_REGENERATED",
        description: `Seção regenerada: ${input.section}`
      }
    });

    return this.getById(organizationId, proposal.id);
  }

  // -------------------------------------------------------------------------
  // Status transitions + CRM integration (spec section 19)
  // -------------------------------------------------------------------------

  async transition(
    organizationId: string,
    userId: string,
    proposalId: string,
    action: ProposalAction,
    options: RejectProposalInput = { markOpportunityLost: false }
  ): Promise<ProposalDTO> {
    const proposal = await this.findOwned(organizationId, proposalId);
    const from = proposal.status as ProposalStatus;

    if (!canTransition(action, from)) {
      throw new ConflictError(
        `Não é possível executar "${action}" a partir do status ${from}`
      );
    }

    const to = transitionTarget(action);
    const now = new Date();

    await this.prisma.proposal.update({
      where: { id: proposal.id },
      data: {
        status: to,
        ...(action === "mark-sent" ? { sentAt: now } : {}),
        ...(action === "accept" ? { acceptedAt: now } : {}),
        ...(action === "reject" ? { rejectedAt: now } : {})
      }
    });

    await this.prisma.proposalEvent.create({
      data: {
        proposalId: proposal.id,
        userId,
        type: "STATUS_CHANGE",
        fromStatus: from,
        toStatus: to,
        description: options.reason ?? null
      }
    });

    await this.syncCrm(organizationId, userId, proposal, action, options);

    return this.getById(organizationId, proposal.id);
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  private async syncCrm(
    organizationId: string,
    userId: string,
    proposal: { id: string; number: string; opportunityId: string | null },
    action: ProposalAction,
    options: RejectProposalInput
  ): Promise<void> {
    if (!proposal.opportunityId) return;

    const activityTitles: Partial<Record<ProposalAction, string>> = {
      "mark-sent": `Proposta ${proposal.number} enviada`,
      accept: `Proposta ${proposal.number} aceita`,
      reject: `Proposta ${proposal.number} recusada`,
      cancel: `Proposta ${proposal.number} cancelada`
    };

    const title = activityTitles[action];
    if (title) {
      await this.prisma.cRMActivity.create({
        data: {
          organizationId,
          opportunityId: proposal.opportunityId,
          userId,
          type: "PROPOSAL",
          title,
          description: options.reason ?? null,
          metadataJson: { proposalId: proposal.id }
        }
      });
    }

    // Opportunity funnel moves (REJECTED only moves to LOST when the user
    // confirmed it — the frontend asks first).
    let targetStatus: OpportunityStatus | null = null;
    if (action === "mark-sent") targetStatus = OpportunityStatus.PROPOSAL;
    if (action === "accept") targetStatus = OpportunityStatus.WON;
    if (action === "reject" && options.markOpportunityLost) {
      targetStatus = OpportunityStatus.LOST;
    }

    if (targetStatus) {
      await this.moveOpportunityForProposal(
        organizationId,
        userId,
        proposal,
        targetStatus,
        options
      );
    }
  }

  /**
   * Proposal milestones are authoritative CRM signals (spec: SENT →
   * PROPOSAL, ACCEPTED → WON): they move the opportunity directly, skipping
   * the step-by-step funnel rules, and record ONLY the milestone that
   * actually happened — intermediate stages are never fabricated.
   */
  private async moveOpportunityForProposal(
    organizationId: string,
    userId: string,
    proposal: { id: string; number: string; opportunityId: string | null },
    targetStatus: OpportunityStatus,
    options: RejectProposalInput
  ): Promise<void> {
    if (!proposal.opportunityId) return;

    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id: proposal.opportunityId, organizationId }
    });
    if (!opportunity) return;

    const from = opportunity.status as OpportunityStatus;
    if (from === targetStatus) return;
    // Never downgrade an opportunity the user already closed.
    if (from === OpportunityStatus.WON || from === OpportunityStatus.ARCHIVED) return;

    const occurredAt = new Date();
    await this.prisma.opportunity.update({
      where: { id: opportunity.id },
      data: {
        status: targetStatus,
        lastActivityAt: occurredAt,
        ...(targetStatus === OpportunityStatus.PROPOSAL
          ? { proposalAt: opportunity.proposalAt ?? occurredAt }
          : {}),
        ...(targetStatus === OpportunityStatus.WON
          ? { wonAt: opportunity.wonAt ?? occurredAt }
          : {}),
        ...(targetStatus === OpportunityStatus.LOST
          ? {
              lostAt: opportunity.lostAt ?? occurredAt,
              lostReason:
                options.reason?.trim() || `Proposta ${proposal.number} recusada`
            }
          : {}),
        activities: {
          create: {
            organizationId,
            userId,
            type: "STATUS_CHANGE",
            title: `Status alterado: ${OPPORTUNITY_STATUS_LABELS[from]} → ${OPPORTUNITY_STATUS_LABELS[targetStatus]}`,
            description: `Via proposta ${proposal.number}`,
            metadataJson: {
              from,
              to: targetStatus,
              proposalId: proposal.id,
              occurredAt: occurredAt.toISOString()
            }
          }
        }
      }
    });
  }

  private async buildContentContext(
    organizationId: string,
    proposal: { companyId: string; opportunityId: string | null; selectedService: string }
  ): Promise<ProposalContentContext> {
    const company = await this.prisma.company.findFirst({
      where: { id: proposal.companyId, organizationId },
      include: {
        websiteAnalyses: { orderBy: { createdAt: "desc" }, take: 1 }
      }
    });
    if (!company) {
      throw new NotFoundError("Empresa");
    }

    const opportunity = proposal.opportunityId
      ? await this.prisma.opportunity.findFirst({
          where: { id: proposal.opportunityId, organizationId }
        })
      : null;

    return {
      company,
      opportunity,
      websiteAnalysis: company.websiteAnalyses[0] ?? null,
      selectedService: proposal.selectedService as RecommendedService
    };
  }

  private async recomputePricing(proposalId: string): Promise<void> {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { items: true }
    });
    if (!proposal) return;

    const pricing = proposalPricingService.compute({
      items: proposal.items.map((item) => ({
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        included: item.included
      })),
      discountValue: proposal.discountValue,
      upfrontPercentage: proposal.upfrontPercentage,
      installmentCount: proposal.installmentCount
    });

    await this.prisma.proposal.update({
      where: { id: proposalId },
      data: {
        subtotal: pricing.subtotal,
        total: pricing.total,
        installmentValue: pricing.installmentValue
      }
    });
  }

  private assertEditable(status: string): void {
    if (!EDITABLE_STATUSES.includes(status as ProposalStatus)) {
      throw new ConflictError(
        "Esta proposta não pode mais ser editada neste status"
      );
    }
  }

  private async findOwned(organizationId: string, proposalId: string) {
    const proposal = await this.prisma.proposal.findFirst({
      where: { id: proposalId, organizationId }
    });
    if (!proposal) {
      throw new NotFoundError("Proposta");
    }
    return proposal;
  }
}

export const proposalService = new ProposalService();
