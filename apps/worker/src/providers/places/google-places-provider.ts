import {
  BusinessStatus,
  type ExternalCompany,
  type ExternalCompanyDetails,
  type MeteredPlacesProvider,
  type PlacesProviderMetrics,
  type SearchCompaniesInput
} from "@prospectflow/shared";
import { buildSearchQuery } from "./search-planner.js";
import {
  parseGoogleAddressComponents,
  type GoogleAddressComponent
} from "./address-parser.js";

const SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const DETAILS_URL = "https://places.googleapis.com/v1/places";

/**
 * Cost control (spec section 7): the search stage requests ONLY discovery
 * fields (identity, address, location, category, status, rating). Contact
 * fields (phone, website, maps url, hours) are fetched per-company in the
 * enrichment stage via Place Details.
 */
const SEARCH_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.primaryTypeDisplayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "nextPageToken"
].join(",");

const DETAILS_FIELD_MASK = [
  "id",
  "displayName",
  "primaryTypeDisplayName",
  "formattedAddress",
  "addressComponents",
  "location",
  "rating",
  "userRatingCount",
  "businessStatus",
  "editorialSummary",
  "regularOpeningHours",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "googleMapsUri"
].join(",");

/** Rough USD list prices per request — internal estimate only. */
const COST_PER_SEARCH_REQUEST = 0.032;
const COST_PER_DETAILS_REQUEST = 0.017;

interface GooglePlace {
  id: string;
  displayName?: { text?: string };
  primaryTypeDisplayName?: { text?: string };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  formattedAddress?: string;
  addressComponents?: GoogleAddressComponent[];
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  editorialSummary?: { text?: string };
}

function mapBusinessStatus(status: string | undefined): BusinessStatus | null {
  switch (status) {
    case "OPERATIONAL":
      return BusinessStatus.OPERATIONAL;
    case "CLOSED_TEMPORARILY":
      return BusinessStatus.CLOSED_TEMPORARILY;
    case "CLOSED_PERMANENTLY":
      return BusinessStatus.CLOSED_PERMANENTLY;
    default:
      return null;
  }
}

export interface GooglePlacesProviderOptions {
  apiKey: string;
  timeoutMs?: number;
  maxRetries?: number;
}

/**
 * Google Places API (New) provider. The API key never leaves the backend
 * and is never included in persisted metadata or error messages.
 */
export class GooglePlacesProvider implements MeteredPlacesProvider {
  readonly name = "google";
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private searchRequestCount = 0;
  private detailsRequestCount = 0;

  constructor(options: GooglePlacesProviderOptions) {
    if (!options.apiKey) {
      throw new Error("GooglePlacesProvider requires GOOGLE_PLACES_API_KEY");
    }
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
  }

  getMetrics(): PlacesProviderMetrics {
    return {
      searchRequestCount: this.searchRequestCount,
      detailsRequestCount: this.detailsRequestCount,
      estimatedCost:
        this.searchRequestCount * COST_PER_SEARCH_REQUEST +
        this.detailsRequestCount * COST_PER_DETAILS_REQUEST
    };
  }

  async searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]> {
    const textQuery = buildSearchQuery(input);
    const companies: ExternalCompany[] = [];
    let pageToken: string | undefined;

    // Text Search caps at 20 results/page and ~60 results per query.
    while (companies.length < input.maxResults) {
      const body: Record<string, unknown> = {
        textQuery,
        pageSize: Math.min(20, input.maxResults - companies.length),
        languageCode: "pt-BR"
      };
      if (input.latitude != null && input.longitude != null) {
        body.locationBias = {
          circle: {
            center: { latitude: input.latitude, longitude: input.longitude },
            radius: Math.min(input.radiusKm * 1000, 50_000)
          }
        };
      }
      if (pageToken) {
        body.pageToken = pageToken;
      }

      this.searchRequestCount += 1;
      const json = await this.request<{
        places?: GooglePlace[];
        nextPageToken?: string;
      }>(SEARCH_URL, {
        method: "POST",
        headers: { "X-Goog-FieldMask": SEARCH_FIELD_MASK },
        body: JSON.stringify(body)
      });

      for (const place of json.places ?? []) {
        companies.push(this.mapPlace(place, input));
      }

      pageToken = json.nextPageToken;
      if (!pageToken || (json.places ?? []).length === 0) break;
    }

    return companies.slice(0, input.maxResults);
  }

  async getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null> {
    this.detailsRequestCount += 1;

    let place: (GooglePlace & { regularOpeningHours?: { weekdayDescriptions?: string[] } }) | null;
    try {
      place = await this.request(`${DETAILS_URL}/${encodeURIComponent(externalId)}`, {
        method: "GET",
        headers: { "X-Goog-FieldMask": DETAILS_FIELD_MASK }
      });
    } catch (error) {
      if (error instanceof GooglePlacesRequestError && error.status === 404) {
        return null;
      }
      throw error;
    }
    if (!place) return null;

    const address = parseGoogleAddressComponents(place.addressComponents);

    return {
      provider: this.name,
      externalId,
      name: place.displayName?.text ?? "",
      category: place.primaryTypeDisplayName?.text ?? null,
      subCategory: null,
      phone: place.nationalPhoneNumber ?? place.internationalPhoneNumber ?? null,
      whatsapp: null,
      email: null,
      websiteUrl: place.websiteUri ?? null,
      instagramUrl: null,
      facebookUrl: null,
      linkedinUrl: null,
      googleMapsUrl: place.googleMapsUri ?? null,
      addressLine: address.streetAddress ?? place.formattedAddress ?? null,
      district: address.district,
      city: address.city,
      state: address.state,
      country: address.country,
      postalCode: address.postalCode,
      latitude: place.location?.latitude ?? null,
      longitude: place.location?.longitude ?? null,
      rating: place.rating ?? null,
      reviewsCount: place.userRatingCount ?? null,
      priceLevel: null,
      businessStatus: mapBusinessStatus(place.businessStatus),
      description: place.editorialSummary?.text ?? null,
      openingHours: place.regularOpeningHours?.weekdayDescriptions ?? null
    };
  }

  private async request<T>(
    url: string,
    init: { method: string; headers: Record<string, string>; body?: string }
  ): Promise<T> {
    let lastError: Error = new Error("Google Places request failed");

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url, {
          method: init.method,
          body: init.body,
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": this.apiKey,
            ...init.headers
          }
        });

        if (response.ok) {
          return (await response.json()) as T;
        }

        const text = await response.text();
        // Never echo the key; response bodies from Google do not contain it.
        const error = new GooglePlacesRequestError(response.status, text.slice(0, 300));

        // 4xx (except 429) will not improve on retry.
        if (response.status !== 429 && response.status < 500) {
          throw error;
        }
        lastError = error;
      } catch (error) {
        if (error instanceof GooglePlacesRequestError && error.status !== 429 && error.status < 500) {
          throw error;
        }
        lastError = error instanceof Error ? error : new Error(String(error));
      } finally {
        clearTimeout(timer);
      }

      if (attempt < this.maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }

    throw lastError;
  }

  private mapPlace(place: GooglePlace, input: SearchCompaniesInput): ExternalCompany {
    const address = parseGoogleAddressComponents(place.addressComponents);
    return {
      provider: this.name,
      externalId: place.id,
      name: place.displayName?.text ?? "Sem nome",
      category: place.primaryTypeDisplayName?.text ?? input.niche,
      subCategory: null,
      phone: null,
      whatsapp: null,
      email: null,
      websiteUrl: null,
      instagramUrl: null,
      facebookUrl: null,
      linkedinUrl: null,
      googleMapsUrl: null,
      addressLine: address.streetAddress ?? place.formattedAddress ?? null,
      district: address.district,
      city: address.city ?? input.city,
      state: address.state ?? input.state,
      country: address.country ?? input.country,
      postalCode: address.postalCode,
      latitude: place.location?.latitude ?? null,
      longitude: place.location?.longitude ?? null,
      rating: place.rating ?? null,
      reviewsCount: place.userRatingCount ?? null,
      priceLevel: null,
      businessStatus: mapBusinessStatus(place.businessStatus)
    };
  }
}

export class GooglePlacesRequestError extends Error {
  constructor(
    readonly status: number,
    detail: string
  ) {
    super(`Google Places request failed (${status}): ${detail}`);
    this.name = "GooglePlacesRequestError";
  }
}
