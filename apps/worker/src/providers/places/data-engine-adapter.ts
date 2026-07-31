import {
  type CompanyCandidate,
  type CompanyDetails,
  type CompanyDetailsProvider,
  type DiscoveryParams,
  type DiscoveryProvider,
  type ExternalCompany,
  type PlacesProvider
} from "@prospectflow/shared";
import { resolveGoogleMapsUrl } from "./google-maps-link.js";

function toCandidate(company: ExternalCompany): CompanyCandidate {
  return {
    provider: company.provider,
    externalId: company.externalId,
    name: company.name,
    category: company.category,
    subCategory: company.subCategory,
    addressLine: company.addressLine,
    district: company.district,
    city: company.city,
    state: company.state,
    country: company.country,
    postalCode: company.postalCode,
    latitude: company.latitude,
    longitude: company.longitude,
    rawContactSignals: {
      phone: company.phone,
      websiteUrl: company.websiteUrl,
      email: company.email
    },
    metadata: {
      whatsapp: company.whatsapp,
      instagramUrl: company.instagramUrl,
      facebookUrl: company.facebookUrl,
      linkedinUrl: company.linkedinUrl,
      googleMapsUrl: resolveGoogleMapsUrl(company.googleMapsUrl, {
        name: company.name,
        addressLine: company.addressLine,
        district: company.district,
        city: company.city,
        state: company.state
      }),
      rating: company.rating,
      reviewsCount: company.reviewsCount,
      priceLevel: company.priceLevel,
      businessStatus: company.businessStatus
    }
  };
}

/**
 * Transitional adapter: exposes the provider-agnostic Data Engine contracts
 * while keeping the mature PlacesProvider API operational during PR 1.
 */
export class PlacesDataEngineAdapter
  implements DiscoveryProvider, CompanyDetailsProvider
{
  constructor(private readonly placesProvider: PlacesProvider) {}

  get name(): string {
    return this.placesProvider.name;
  }

  async discover(params: DiscoveryParams): Promise<CompanyCandidate[]> {
    const { organizationId: _organizationId, ...input } = params;
    const companies = await this.placesProvider.searchCompanies(input);
    return companies.map(toCandidate);
  }

  async getDetails(externalId: string): Promise<CompanyDetails | null> {
    const details = await this.placesProvider.getCompanyDetails(externalId);
    if (!details) return null;

    return {
      externalId: details.externalId,
      description: details.description,
      openingHours: details.openingHours,
      phone: details.phone,
      websiteUrl: details.websiteUrl,
      email: details.email,
      instagramUrl: details.instagramUrl,
      rating: details.rating,
      reviewsCount: details.reviewsCount
    };
  }
}
