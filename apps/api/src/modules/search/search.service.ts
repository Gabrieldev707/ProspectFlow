import {
  CreditService,
  InsufficientCreditsDbError,
  getPrisma,
  upsertJobRecord
} from "@prospectflow/database";
import {
  CREDIT_COSTS,
  QUEUES,
  type CreateSearchInput,
  type ListSearchesQuery,
  type PaginatedDTO,
  type SearchDTO
} from "@prospectflow/shared";
import {
  AppError,
  ConflictError,
  InsufficientCreditsError,
  NotFoundError
} from "../../lib/errors.js";
import { paginate, skipTake } from "../../lib/pagination.js";
import { serializeSearch } from "../../lib/serializers.js";
import { enqueueCompanyDiscovery } from "../../queues/index.js";

export class SearchService {
  private get prisma() {
    return getPrisma();
  }

  private get credits() {
    return new CreditService(this.prisma);
  }

  async create(
    organizationId: string,
    userId: string,
    input: CreateSearchInput
  ): Promise<SearchDTO> {
    try {
      await this.credits.consume({
        organizationId,
        amount: CREDIT_COSTS.SEARCH_CREATE,
        description: `Criação de pesquisa: ${input.name}`,
        referenceType: "SEARCH"
      });
    } catch (error) {
      if (error instanceof InsufficientCreditsDbError) {
        throw new InsufficientCreditsError(error.required, error.available);
      }
      throw error;
    }

    let search;
    try {
      search = await this.prisma.search.create({
        data: {
          organizationId,
          createdById: userId,
          name: input.name,
          country: input.country,
          state: input.state,
          city: input.city,
          district: input.district ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          radiusKm: input.radiusKm,
          niche: input.niche,
          keywords: input.keywords,
          maxResults: input.maxResults,
          status: "DRAFT"
        }
      });
    } catch (error) {
      // The credit was already debited; give it back if the search was not created.
      await this.credits
        .add({
          organizationId,
          amount: CREDIT_COSTS.SEARCH_CREATE,
          description: `Estorno — criação de pesquisa falhou: ${input.name}`,
          type: "REFUND",
          referenceType: "SEARCH"
        })
        .catch(() => undefined);
      throw error;
    }

    return serializeSearch(search);
  }

  async list(
    organizationId: string,
    query: ListSearchesQuery
  ): Promise<PaginatedDTO<SearchDTO>> {
    const where = {
      organizationId,
      ...(query.status ? { status: query.status } : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.search.findMany({
        where,
        orderBy: { createdAt: "desc" },
        ...skipTake(query.page, query.perPage)
      }),
      this.prisma.search.count({ where })
    ]);

    return paginate(rows.map(serializeSearch), total, query.page, query.perPage);
  }

  async getById(organizationId: string, searchId: string): Promise<SearchDTO> {
    const search = await this.findOwned(organizationId, searchId);
    return serializeSearch(search);
  }

  async run(organizationId: string, searchId: string): Promise<SearchDTO> {
    const search = await this.findOwned(organizationId, searchId);

    // Conditional update = atomic claim: two concurrent run() calls cannot
    // both pass a status check and enqueue duplicate discovery jobs.
    const claimed = await this.prisma.search.updateMany({
      where: {
        id: search.id,
        organizationId,
        status: { notIn: ["QUEUED", "RUNNING"] }
      },
      data: {
        status: "QUEUED",
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
        processedCompanies: 0
      }
    });

    if (claimed.count === 0) {
      throw new ConflictError("Esta pesquisa já está em processamento");
    }

    const updated = await this.findOwned(organizationId, searchId);

    const jobId = await enqueueCompanyDiscovery({ searchId: search.id, organizationId });
    await upsertJobRecord(this.prisma, {
      queue: QUEUES.COMPANY_DISCOVERY,
      jobId,
      type: "company-discovery",
      organizationId,
      payload: { searchId: search.id }
    });

    return serializeSearch(updated);
  }

  async cancel(organizationId: string, searchId: string): Promise<SearchDTO> {
    const search = await this.findOwned(organizationId, searchId);

    if (search.status !== "QUEUED" && search.status !== "RUNNING") {
      throw new ConflictError("Só é possível cancelar pesquisas em execução");
    }

    const updated = await this.prisma.search.update({
      where: { id: search.id },
      data: { status: "CANCELLED", finishedAt: new Date() }
    });

    return serializeSearch(updated);
  }

  async retry(organizationId: string, searchId: string): Promise<SearchDTO> {
    const search = await this.findOwned(organizationId, searchId);

    if (search.status !== "FAILED" && search.status !== "CANCELLED") {
      throw new ConflictError("Só é possível reprocessar pesquisas com falha ou canceladas");
    }

    return this.run(organizationId, searchId);
  }

  async delete(organizationId: string, searchId: string): Promise<void> {
    const search = await this.findOwned(organizationId, searchId);

    if (search.status === "RUNNING" || search.status === "QUEUED") {
      throw new AppError(409, "CONFLICT", "Cancele a pesquisa antes de excluí-la");
    }

    await this.prisma.search.delete({ where: { id: search.id } });
  }

  private async findOwned(organizationId: string, searchId: string) {
    const search = await this.prisma.search.findFirst({
      where: { id: searchId, organizationId }
    });
    if (!search) {
      throw new NotFoundError("Pesquisa");
    }
    return search;
  }
}

export const searchService = new SearchService();
