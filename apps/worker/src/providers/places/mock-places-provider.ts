import crypto from "node:crypto";
import {
  BusinessStatus,
  type ExternalCompany,
  type ExternalCompanyDetails,
  type PlacesProvider,
  type SearchCompaniesInput
} from "@prospectflow/shared";

interface Archetype {
  /** Suffix combined with the niche to build the company name. */
  nameTemplate: (niche: string, index: number) => string;
  category: (niche: string) => string;
  websiteUrl: string | null;
  instagram: boolean;
  phone: boolean;
  email: boolean;
  rating: [number, number];
  reviews: [number, number];
  businessStatus: BusinessStatus;
}

/**
 * MockPlacesProvider (spec section 26): realistic companies covering the
 * documented archetypes — no website + great reputation, old website,
 * Instagram-only, strong website, closed business, no phone, etc.
 *
 * Website URLs point to real stable hosts so the real WebsiteAnalyzer can
 * exercise every path: example.com (reachable), neverssl.com (no SSL) and
 * an NXDOMAIN host (site down).
 */
const ARCHETYPES: Archetype[] = [
  {
    // Estrela sem site: reputação forte, nenhum site (deve pontuar ~90)
    nameTemplate: (niche, index) => `${nichePrefix(niche)} Premium ${index}`,
    category: (niche) => niche,
    websiteUrl: null,
    instagram: true,
    phone: true,
    email: false,
    rating: [4.6, 5.0],
    reviews: [120, 600],
    businessStatus: BusinessStatus.OPERATIONAL
  },
  {
    // Site antigo sem SSL
    nameTemplate: (niche, index) => `${nichePrefix(niche)} Tradição ${index}`,
    category: (niche) => niche,
    websiteUrl: "http://neverssl.com",
    instagram: false,
    phone: true,
    email: true,
    rating: [3.8, 4.6],
    reviews: [30, 200],
    businessStatus: BusinessStatus.OPERATIONAL
  },
  {
    // Só Instagram, empresa pequena
    nameTemplate: (niche, index) => `Studio ${nichePrefix(niche)} ${index}`,
    category: (niche) => niche,
    websiteUrl: null,
    instagram: true,
    phone: true,
    email: false,
    rating: [4.2, 4.9],
    reviews: [5, 60],
    businessStatus: BusinessStatus.OPERATIONAL
  },
  {
    // Site forte e moderno (score deve cair)
    nameTemplate: (niche, index) => `${nichePrefix(niche)} Group ${index}`,
    category: (niche) => niche,
    websiteUrl: "https://example.com",
    instagram: true,
    phone: true,
    email: true,
    rating: [4.0, 4.8],
    reviews: [80, 400],
    businessStatus: BusinessStatus.OPERATIONAL
  },
  {
    // Site fora do ar
    nameTemplate: (niche, index) => `${nichePrefix(niche)} Center ${index}`,
    category: (niche) => niche,
    websiteUrl: "https://site-fora-do-ar.prospectflow.invalid",
    instagram: false,
    phone: true,
    email: false,
    rating: [3.9, 4.7],
    reviews: [40, 250],
    businessStatus: BusinessStatus.OPERATIONAL
  },
  {
    // Empresa permanentemente fechada (deve ser score 0)
    nameTemplate: (niche, index) => `Antigo ${nichePrefix(niche)} ${index}`,
    category: (niche) => niche,
    websiteUrl: null,
    instagram: false,
    phone: false,
    email: false,
    rating: [3.0, 4.5],
    reviews: [10, 100],
    businessStatus: BusinessStatus.CLOSED_PERMANENTLY
  },
  {
    // Sem telefone e sem site — pouquíssimos dados
    nameTemplate: (niche, index) => `${nichePrefix(niche)} Popular ${index}`,
    category: (niche) => niche,
    websiteUrl: null,
    instagram: false,
    phone: false,
    email: false,
    rating: [3.5, 4.4],
    reviews: [0, 15],
    businessStatus: BusinessStatus.OPERATIONAL
  }
];

const DISTRICTS = ["Centro", "Jardins", "Vila Nova", "Bela Vista", "Alto da Colina"];
const STREETS = ["Rua das Flores", "Av. Brasil", "Rua XV de Novembro", "Av. Paulista", "Rua do Comércio"];

function nichePrefix(niche: string): string {
  const clean = niche.trim();
  if (!clean) return "Empresa";
  const words = clean.split(/\s+/);
  const first = words[0] ?? "Empresa";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/** Deterministic pseudo-random from a seed string, so reruns are stable. */
function seededRandom(seed: string): () => number {
  let hash = crypto.createHash("sha256").update(seed).digest();
  let index = 0;
  return () => {
    if (index >= hash.length - 4) {
      hash = crypto.createHash("sha256").update(hash).digest();
      index = 0;
    }
    const value = hash.readUInt32BE(index) / 0xffffffff;
    index += 4;
    return value;
  };
}

export class MockPlacesProvider implements PlacesProvider {
  readonly name = "mock";

  async searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]> {
    const random = seededRandom(
      `${input.city}|${input.niche}|${input.district ?? ""}`
    );
    const total = Math.min(input.maxResults, 40);
    const companies: ExternalCompany[] = [];

    for (let index = 0; index < total; index++) {
      const archetype = ARCHETYPES[index % ARCHETYPES.length];
      if (!archetype) continue;

      const [ratingMin, ratingMax] = archetype.rating;
      const [reviewsMin, reviewsMax] = archetype.reviews;
      const rating = Math.round((ratingMin + random() * (ratingMax - ratingMin)) * 10) / 10;
      const reviews = Math.floor(reviewsMin + random() * (reviewsMax - reviewsMin));
      const district = input.district ?? DISTRICTS[index % DISTRICTS.length] ?? "Centro";
      const street = STREETS[index % STREETS.length] ?? "Rua Principal";
      const name = archetype.nameTemplate(input.niche, index + 1);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
      const externalId = `mock-${crypto
        .createHash("md5")
        .update(`${input.city}|${name}`)
        .digest("hex")
        .slice(0, 16)}`;

      companies.push({
        provider: this.name,
        externalId,
        name,
        category: archetype.category(input.niche),
        subCategory: null,
        phone: archetype.phone
          ? `+55 11 9${Math.floor(1000 + random() * 8999)}-${Math.floor(1000 + random() * 8999)}`
          : null,
        whatsapp: archetype.phone && random() > 0.4
          ? `+55 11 9${Math.floor(1000 + random() * 8999)}-${Math.floor(1000 + random() * 8999)}`
          : null,
        email: archetype.email ? `contato@${slug.slice(0, 20)}.com.br` : null,
        websiteUrl: archetype.websiteUrl,
        instagramUrl: archetype.instagram ? `https://instagram.com/${slug.slice(0, 24)}` : null,
        facebookUrl: random() > 0.6 ? `https://facebook.com/${slug.slice(0, 24)}` : null,
        linkedinUrl: null,
        googleMapsUrl: `https://maps.google.com/?q=${encodeURIComponent(name)}`,
        addressLine: `${street}, ${Math.floor(50 + random() * 1950)}`,
        district,
        city: input.city,
        state: input.state,
        country: input.country,
        postalCode: `0${Math.floor(1000 + random() * 8999)}-${Math.floor(100 + random() * 899)}`,
        latitude: (input.latitude ?? -23.55) + (random() - 0.5) * 0.08,
        longitude: (input.longitude ?? -46.63) + (random() - 0.5) * 0.08,
        rating: reviews > 0 ? rating : null,
        reviewsCount: reviews,
        priceLevel: Math.floor(1 + random() * 3),
        businessStatus: archetype.businessStatus
      });
    }

    // Simulate network latency for realistic progress UX.
    await new Promise((resolve) => setTimeout(resolve, 400));

    return companies;
  }

  async getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null> {
    // The mock search already returns full data; enrichment adds a description.
    return {
      provider: this.name,
      externalId,
      name: "",
      category: null,
      subCategory: null,
      phone: null,
      whatsapp: null,
      email: null,
      websiteUrl: null,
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
      description:
        "Negócio local com atendimento presencial e boa reputação entre os clientes da região.",
      openingHours: ["Seg-Sex: 08:00-18:00", "Sáb: 08:00-13:00"]
    };
  }
}
