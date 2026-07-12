import {
  type ExternalCompany,
  type ExternalCompanyDetails,
  type MeteredPlacesProvider,
  type PlacesProviderMetrics,
  type SearchCompaniesInput
} from "@prospectflow/shared";
import { mapNicheToGeoapifyCategories } from "./geoapify-categories.js";

const GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const PLACES_URL = "https://api.geoapify.com/v2/places";
const DETAILS_URL = "https://api.geoapify.com/v2/place-details";

const PAGE_SIZE = 20;

/**
 * Geoapify feature properties (Places + Geocoding). Data is OSM-based:
 * ratings, review counts and reliable operational status DO NOT exist —
 * those fields are always null here, never fabricated.
 */
interface GeoapifyProperties {
  place_id?: string;
  name?: string;
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
  street?: string;
  housenumber?: string;
  suburb?: string;
  district?: string;
  city?: string;
  state?: string;
  state_code?: string;
  country?: string;
  postcode?: string;
  lat?: number;
  lon?: number;
  categories?: string[];
  website?: string;
  contact?: { phone?: string; email?: string };
  opening_hours?: string;
  datasource?: { raw?: Record<string, unknown> };
}

interface GeoapifyFeature {
  properties?: GeoapifyProperties;
}

export class GeoapifyRequestError extends Error {
  constructor(
    readonly status: number,
    detail: string
  ) {
    super(`Geoapify request failed (${status}): ${detail}`);
    this.name = "GeoapifyRequestError";
  }
}

export class GeoapifyRateLimitError extends GeoapifyRequestError {
  constructor(detail = "limite temporário de requisições atingido") {
    super(429, detail);
    this.name = "GeoapifyRateLimitError";
  }
}

export interface GeoapifyPlacesProviderOptions {
  apiKey: string;
  timeoutMs?: number;
  maxRetries?: number;
  rateLimitCooldownMs?: number;
}

/**
 * Geoapify provider (OSM-based). The API key never leaves the backend and
 * is stripped from any error message before it can be logged.
 *
 * Search flow: geocode the region once (cached) → Places search by
 * category inside a circle filter → normalize. Missing fields are null —
 * zero would be a real value, null means "unknown".
 */
export class GeoapifyPlacesProvider implements MeteredPlacesProvider {
  readonly name = "geoapify";
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly rateLimitCooldownMs: number;
  private rateLimitedUntil = 0;
  private searchRequestCount = 0;
  private detailsRequestCount = 0;
  private readonly geocodeCache = new Map<string, { lat: number; lon: number }>();

  constructor(options: GeoapifyPlacesProviderOptions) {
    if (!options.apiKey) {
      throw new Error("GeoapifyPlacesProvider requires GEOAPIFY_API_KEY");
    }
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.rateLimitCooldownMs = options.rateLimitCooldownMs ?? 60_000;
  }

  getMetrics(): PlacesProviderMetrics {
    return {
      searchRequestCount: this.searchRequestCount,
      detailsRequestCount: this.detailsRequestCount,
      // Free tier: no USD cost; request counts still tracked for visibility.
      estimatedCost: 0
    };
  }

  async searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]> {
    const center = await this.resolveCenter(input);
    const categories = mapNicheToGeoapifyCategories(input.niche, input.keywords);
    const radiusMeters = Math.min(Math.max(input.radiusKm, 1) * 1000, 50_000);

    const companies: ExternalCompany[] = [];
    let offset = 0;

    while (companies.length < input.maxResults) {
      const limit = Math.min(PAGE_SIZE, input.maxResults - companies.length);
      const params = new URLSearchParams({
        categories: categories.join(","),
        filter: `circle:${center.lon},${center.lat},${radiusMeters}`,
        bias: `proximity:${center.lon},${center.lat}`,
        limit: String(limit),
        offset: String(offset),
        lang: "pt",
        apiKey: this.apiKey
      });

      this.searchRequestCount += 1;
      const json = await this.request<{ features?: GeoapifyFeature[] }>(
        `${PLACES_URL}?${params.toString()}`
      );

      const features = json.features ?? [];
      for (const feature of features) {
        const company = this.mapFeature(feature.properties, input);
        if (company) companies.push(company);
      }

      if (features.length < limit) break;
      offset += features.length;
    }

    return companies.slice(0, input.maxResults);
  }

  async getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null> {
    const params = new URLSearchParams({
      id: externalId,
      lang: "pt",
      apiKey: this.apiKey
    });

    this.detailsRequestCount += 1;
    let json: { features?: GeoapifyFeature[] };
    try {
      json = await this.request(`${DETAILS_URL}?${params.toString()}`);
    } catch (error) {
      // Unknown/invalid id: no details, not a pipeline failure.
      if (
        error instanceof GeoapifyRequestError &&
        (error.status === 400 || error.status === 404)
      ) {
        return null;
      }
      throw error;
    }

    const props = json.features?.[0]?.properties;
    if (!props) return null;

    const base = this.mapFeature(props, null);
    if (!base) return null;

    return {
      ...base,
      description: null,
      openingHours: this.openingHours(props)
    };
  }

  // -------------------------------------------------------------------------

  /** Nominatim-free geocoding: same Geoapify key, cached per region text. */
  private async resolveCenter(
    input: SearchCompaniesInput
  ): Promise<{ lat: number; lon: number }> {
    if (input.latitude != null && input.longitude != null) {
      return { lat: input.latitude, lon: input.longitude };
    }

    const text = [input.district, input.city, input.state, input.country]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join(", ");

    const cached = this.geocodeCache.get(text);
    if (cached) return cached;

    const params = new URLSearchParams({
      text,
      limit: "1",
      format: "json",
      lang: "pt",
      apiKey: this.apiKey
    });

    this.searchRequestCount += 1;
    const json = await this.request<{
      results?: { lat?: number; lon?: number }[];
    }>(`${GEOCODE_URL}?${params.toString()}`);

    const first = json.results?.[0];
    if (first?.lat == null || first?.lon == null) {
      throw new Error(
        `Geoapify: não foi possível localizar a região "${text}" para a pesquisa`
      );
    }

    const center = { lat: first.lat, lon: first.lon };
    this.geocodeCache.set(text, center);
    return center;
  }

  private mapFeature(
    props: GeoapifyProperties | undefined,
    input: SearchCompaniesInput | null
  ): ExternalCompany | null {
    if (!props?.place_id || !props.name || props.lat == null || props.lon == null) {
      // Unnamed POIs are useless for prospecting; without place_id there is
      // no stable identity for dedupe (externalProvider + externalId).
      return null;
    }

    const streetAddress =
      props.address_line2 ??
      [props.street, props.housenumber].filter(Boolean).join(", ") ??
      null;

    return {
      provider: this.name,
      externalId: props.place_id,
      name: props.name,
      category: input?.niche ?? this.primaryCategory(props),
      subCategory: this.primaryCategory(props),
      phone: props.contact?.phone ?? this.rawTag(props, "phone", "contact:phone"),
      whatsapp: null,
      email: props.contact?.email ?? this.rawTag(props, "email", "contact:email"),
      websiteUrl: props.website ?? this.rawTag(props, "website", "contact:website"),
      instagramUrl: this.rawTag(props, "contact:instagram"),
      facebookUrl: this.rawTag(props, "contact:facebook"),
      linkedinUrl: null,
      googleMapsUrl: null,
      addressLine: streetAddress || (props.formatted ?? null),
      district: props.suburb ?? props.district ?? null,
      city: props.city ?? null,
      state: props.state_code ?? props.state ?? null,
      country: props.country ?? null,
      postalCode: props.postcode ?? null,
      latitude: props.lat,
      longitude: props.lon,
      // OSM-based data: these DO NOT exist. Null = unknown, never 0.
      rating: null,
      reviewsCount: null,
      priceLevel: null,
      businessStatus: null
    };
  }

  private primaryCategory(props: GeoapifyProperties): string | null {
    const categories = props.categories ?? [];
    if (categories.length === 0) return null;
    // The most specific (longest) category id describes the place best.
    return [...categories].sort((a, b) => b.length - a.length)[0] ?? null;
  }

  private rawTag(props: GeoapifyProperties, ...keys: string[]): string | null {
    const raw = props.datasource?.raw ?? {};
    for (const key of keys) {
      const value = raw[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    return null;
  }

  private openingHours(props: GeoapifyProperties): string[] | null {
    const value =
      props.opening_hours ?? this.rawTag(props, "opening_hours") ?? null;
    return value ? [value] : null;
  }

  private async request<T>(url: string): Promise<T> {
    if (Date.now() < this.rateLimitedUntil) {
      throw new GeoapifyRateLimitError("circuit breaker de rate limit ativo");
    }

    let lastError: Error = new Error("Geoapify request failed");

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url, { signal: controller.signal });

        if (response.ok) {
          return (await response.json()) as T;
        }

        const text = await response.text();
        const error = new GeoapifyRequestError(
          response.status,
          this.sanitize(text.slice(0, 300))
        );

        if (response.status === 429) {
          this.rateLimitedUntil = Date.now() + this.rateLimitCooldownMs;
          throw new GeoapifyRateLimitError(this.sanitize(text.slice(0, 300)));
        }

        // 4xx will not improve on retry.
        if (response.status < 500) {
          throw error;
        }
        lastError = error;
      } catch (error) {
        if (
          error instanceof GeoapifyRequestError &&
          error.status < 500
        ) {
          throw error;
        }
        lastError =
          error instanceof Error
            ? new Error(this.sanitize(error.message))
            : new Error(String(error));
      } finally {
        clearTimeout(timer);
      }

      if (attempt < this.maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }

    throw lastError;
  }

  /** The API key must never appear in logs or persisted error messages. */
  private sanitize(text: string): string {
    return text.split(this.apiKey).join("***");
  }
}
