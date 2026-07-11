import {
  isMeteredPlacesProvider,
  type ExternalCompany,
  type PlacesProvider,
  type PlacesProviderMetrics,
  type SearchCompaniesInput
} from "@prospectflow/shared";

/**
 * Builds the text query for a niche + location search (spec section 6).
 * Example: "Clínicas odontológicas em Moema, São Paulo, SP, Brasil".
 */
export function buildSearchQuery(input: SearchCompaniesInput): string {
  const locationText = [input.district, input.city, input.state, input.country]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(", ");
  const keywordText =
    input.keywords.length > 0 ? ` ${input.keywords.join(" ")}` : "";
  return `${input.niche}${keywordText} em ${locationText}`;
}

export interface SearchPlanResult {
  companies: ExternalCompany[];
  metrics: PlacesProviderMetrics & { query: string };
}

/**
 * SearchPlanner — orchestrates the discovery call: builds the query,
 * delegates pagination to the provider, deduplicates by externalId,
 * enforces maxResults and reports request/cost metrics.
 *
 * Deliberately simple (no geographic grid): validate the plain
 * district+city+niche search first, as the spec mandates.
 */
export class SearchPlanner {
  constructor(private readonly provider: PlacesProvider) {}

  async execute(input: SearchCompaniesInput): Promise<SearchPlanResult> {
    // The provider instance is shared across searches: metrics must be
    // measured as a delta around this execution, not read as totals.
    const before = this.snapshotMetrics();
    const results = await this.provider.searchCompanies(input);
    const after = this.snapshotMetrics();

    const seen = new Set<string>();
    const companies: ExternalCompany[] = [];
    for (const company of results) {
      if (seen.has(company.externalId)) continue;
      seen.add(company.externalId);
      companies.push(company);
      if (companies.length >= input.maxResults) break;
    }

    return {
      companies,
      metrics: {
        searchRequestCount: after.searchRequestCount - before.searchRequestCount,
        detailsRequestCount: after.detailsRequestCount - before.detailsRequestCount,
        estimatedCost: after.estimatedCost - before.estimatedCost,
        query: buildSearchQuery(input)
      }
    };
  }

  private snapshotMetrics(): PlacesProviderMetrics {
    return isMeteredPlacesProvider(this.provider)
      ? this.provider.getMetrics()
      : { searchRequestCount: 0, detailsRequestCount: 0, estimatedCost: 0 };
  }
}
