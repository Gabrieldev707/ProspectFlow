import {
  BusinessStatus,
  type ExternalCompany,
  type ExternalCompanyDetails,
  type PlacesProvider,
  type SearchCompaniesInput
} from "@prospectflow/shared";

const SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const DETAILS_URL = "https://places.googleapis.com/v1/places";

const SEARCH_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.primaryTypeDisplayName",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.formattedAddress",
  "places.addressComponents",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.businessStatus",
  "nextPageToken"
].join(",");

interface GooglePlace {
  id: string;
  displayName?: { text?: string };
  primaryTypeDisplayName?: { text?: string };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  formattedAddress?: string;
  addressComponents?: {
    longText?: string;
    types?: string[];
  }[];
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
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

function mapPriceLevel(priceLevel: string | undefined): number | null {
  const map: Record<string, number> = {
    PRICE_LEVEL_FREE: 0,
    PRICE_LEVEL_INEXPENSIVE: 1,
    PRICE_LEVEL_MODERATE: 2,
    PRICE_LEVEL_EXPENSIVE: 3,
    PRICE_LEVEL_VERY_EXPENSIVE: 4
  };
  return priceLevel ? (map[priceLevel] ?? null) : null;
}

function componentOf(place: GooglePlace, type: string): string | null {
  const component = place.addressComponents?.find((entry) =>
    entry.types?.includes(type)
  );
  return component?.longText ?? null;
}

/**
 * Google Places API (New) provider. Requires GOOGLE_PLACES_API_KEY.
 */
export class GooglePlacesProvider implements PlacesProvider {
  readonly name = "google";

  constructor(private readonly apiKey: string) {
    if (!apiKey) {
      throw new Error("GooglePlacesProvider requires GOOGLE_PLACES_API_KEY");
    }
  }

  async searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]> {
    const locationText = [input.district, input.city, input.state, input.country]
      .filter(Boolean)
      .join(", ");
    const keywordText = input.keywords.length > 0 ? ` ${input.keywords.join(" ")}` : "";
    const textQuery = `${input.niche}${keywordText} em ${locationText}`;

    const companies: ExternalCompany[] = [];
    let pageToken: string | undefined;

    while (companies.length < input.maxResults) {
      const body: Record<string, unknown> = {
        textQuery,
        maxResultCount: Math.min(20, input.maxResults - companies.length),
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

      const response = await fetch(SEARCH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": this.apiKey,
          "X-Goog-FieldMask": SEARCH_FIELD_MASK
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(
          `Google Places search failed (${response.status}): ${text.slice(0, 300)}`
        );
      }

      const json = (await response.json()) as {
        places?: GooglePlace[];
        nextPageToken?: string;
      };

      for (const place of json.places ?? []) {
        companies.push(this.mapPlace(place, input));
      }

      pageToken = json.nextPageToken;
      if (!pageToken || (json.places ?? []).length === 0) break;
    }

    return companies.slice(0, input.maxResults);
  }

  async getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null> {
    const response = await fetch(`${DETAILS_URL}/${encodeURIComponent(externalId)}`, {
      headers: {
        "X-Goog-Api-Key": this.apiKey,
        "X-Goog-FieldMask":
          "id,displayName,editorialSummary,regularOpeningHours,nationalPhoneNumber,websiteUri"
      }
    });

    if (response.status === 404) return null;
    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `Google Places details failed (${response.status}): ${text.slice(0, 300)}`
      );
    }

    const place = (await response.json()) as GooglePlace & {
      regularOpeningHours?: { weekdayDescriptions?: string[] };
    };

    return {
      provider: this.name,
      externalId,
      name: place.displayName?.text ?? "",
      category: place.primaryTypeDisplayName?.text ?? null,
      subCategory: null,
      phone: place.nationalPhoneNumber ?? null,
      whatsapp: null,
      email: null,
      websiteUrl: place.websiteUri ?? null,
      instagramUrl: null,
      facebookUrl: null,
      linkedinUrl: null,
      googleMapsUrl: null,
      addressLine: null,
      district: null,
      city: null,
      state: null,
      country: null,
      postalCode: null,
      latitude: null,
      longitude: null,
      rating: null,
      reviewsCount: null,
      priceLevel: null,
      businessStatus: null,
      description: place.editorialSummary?.text ?? null,
      openingHours: place.regularOpeningHours?.weekdayDescriptions ?? null
    };
  }

  private mapPlace(place: GooglePlace, input: SearchCompaniesInput): ExternalCompany {
    return {
      provider: this.name,
      externalId: place.id,
      name: place.displayName?.text ?? "Sem nome",
      category: place.primaryTypeDisplayName?.text ?? input.niche,
      subCategory: null,
      phone: place.nationalPhoneNumber ?? place.internationalPhoneNumber ?? null,
      whatsapp: null,
      email: null,
      websiteUrl: place.websiteUri ?? null,
      instagramUrl: null,
      facebookUrl: null,
      linkedinUrl: null,
      googleMapsUrl: place.googleMapsUri ?? null,
      addressLine: place.formattedAddress ?? null,
      district: componentOf(place, "sublocality_level_1"),
      city: componentOf(place, "administrative_area_level_2") ?? input.city,
      state: componentOf(place, "administrative_area_level_1") ?? input.state,
      country: componentOf(place, "country") ?? input.country,
      postalCode: componentOf(place, "postal_code"),
      latitude: place.location?.latitude ?? null,
      longitude: place.location?.longitude ?? null,
      rating: place.rating ?? null,
      reviewsCount: place.userRatingCount ?? null,
      priceLevel: mapPriceLevel(place.priceLevel),
      businessStatus: mapBusinessStatus(place.businessStatus)
    };
  }
}
