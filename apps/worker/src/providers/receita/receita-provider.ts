import { getPrisma } from "@prospectflow/database";
import {
  BusinessStatus,
  type ExternalCompany,
  type ExternalCompanyDetails,
  type PlacesProvider,
  type SearchCompaniesInput
} from "@prospectflow/shared";
import { buildGoogleMapsSearchUrl } from "../places/google-maps-link.js";
import { mapNicheToCnaes, labelForCnae } from "./cnae-map.js";
import { normalizeName, SITUACAO_ATIVA } from "./receita-parser.js";

/**
 * Descoberta a partir do censo oficial da Receita Federal.
 *
 * Implementa o MESMO contrato `PlacesProvider` que Geoapify e Google Places —
 * por isso todo o pipeline (discovery → enriquecimento → website → scoring →
 * Hermes) roda sem alteração. A diferença é que a consulta é SQL local, não
 * uma API externa: custo zero e resposta instantânea.
 *
 * O que esta fonte entrega e o OpenStreetMap não entregava:
 *   - TELEFONE e E-MAIL declarados à Receita
 *   - CNAE (o segmento oficial — nada de "barbearia" virar "bar")
 *   - SITUAÇÃO CADASTRAL (a empresa ainda existe?)
 *
 * O que ela NÃO entrega: website, redes sociais, nota/avaliações e coordenadas.
 * Isso continua vindo do Serper (site/Instagram) e do Geoapify (geo).
 */
/**
 * A Receita publica o município SEM ACENTO e em caixa alta ("SOLANEA",
 * "SAO BENTO", "MOSSORO"). Quem pesquisa escreve com acento.
 *
 * `mode: "insensitive"` do Prisma resolve só a caixa — "Solânea" continuava
 * sem casar com "SOLANEA" e a busca voltava VAZIA, sem erro nenhum. Falha
 * silenciosa: parecia que a cidade não tinha empresas do nicho, quando na
 * verdade a consulta nunca encontrava a cidade. Metade das cidades-alvo tem
 * acento (Mossoró, Solânea, São Bento, Juazeiro...), então o buraco era grande.
 */
export function normalizeMunicipio(city: string): string {
  return city
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();
}

export class ReceitaPlacesProvider implements PlacesProvider {
  readonly name = "receita";

  private get prisma() {
    return getPrisma();
  }

  async searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]> {
    const cnaes = mapNicheToCnaes(input.niche, input.keywords);
    // Nicho não mapeado devolve VAZIO, não devolve lixo. Ausência de resultado
    // é honesta e visível; resultado errado envenena a proposta.
    if (cnaes.length === 0) return [];

    const rows = await this.prisma.receitaEstabelecimento.findMany({
      where: {
        uf: input.state.trim().toUpperCase().slice(0, 2),
        municipio: { equals: normalizeMunicipio(input.city), mode: "insensitive" },
        cnaePrincipal: { in: cnaes },
        situacaoCadastral: SITUACAO_ATIVA,
        ...(input.district
          ? { bairro: { equals: input.district.trim(), mode: "insensitive" } }
          : {})
      },
      take: Math.max(1, Math.min(input.maxResults, 200)),
      orderBy: { cnpj: "asc" }
    });

    return rows.map((row) => this.toExternalCompany(row));
  }

  async getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null> {
    const row = await this.prisma.receitaEstabelecimento.findUnique({
      where: { cnpj: externalId }
    });
    if (!row) return null;
    return {
      ...this.toExternalCompany(row),
      description: null,
      openingHours: null
    };
  }

  private toExternalCompany(row: {
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    cnaePrincipal: string;
    logradouro: string | null;
    numero: string | null;
    bairro: string | null;
    municipio: string;
    uf: string;
    cep: string | null;
    telefone1: string | null;
    telefone2: string | null;
    email: string | null;
  }): ExternalCompany {
    // Nome fantasia é como o cliente conhece a empresa; a razão social é o
    // registro legal. Preferimos o fantasia, com fallback para a razão.
    const name = row.nomeFantasia?.trim() || row.razaoSocial.trim();
    const addressLine = [row.logradouro, row.numero].filter(Boolean).join(", ") || null;

    return {
      provider: this.name,
      externalId: row.cnpj,
      name,
      category: labelForCnae(row.cnaePrincipal),
      subCategory: row.cnaePrincipal,
      phone: row.telefone1,
      // O telefone secundário costuma ser celular/WhatsApp, mas isso NÃO é
      // confirmado pela Receita. Não afirmamos o que não sabemos.
      whatsapp: null,
      email: row.email,
      websiteUrl: null,
      instagramUrl: null,
      facebookUrl: null,
      linkedinUrl: null,
      googleMapsUrl: buildGoogleMapsSearchUrl({
        name,
        addressLine,
        district: row.bairro,
        city: row.municipio,
        state: row.uf
      }),
      addressLine,
      district: row.bairro,
      city: row.municipio,
      state: row.uf,
      country: "Brasil",
      postalCode: row.cep,
      // A Receita não georreferencia: quem preenche isso é o Geoapify.
      latitude: null,
      longitude: null,
      rating: null,
      reviewsCount: null,
      priceLevel: null,
      // Situação cadastral ATIVA é o dado mais confiável que temos sobre a
      // empresa estar viva — melhor que qualquer outra fonte.
      businessStatus: BusinessStatus.OPERATIONAL
    };
  }
}

/**
 * O que esta fonte sabe informar. O motor de score usa isto para NÃO penalizar
 * a empresa por não ter nota/avaliações — a Receita simplesmente não tem esse
 * campo, e ausência de dado não é sinal negativo.
 */
export const RECEITA_CAPABILITIES = {
  ratings: false,
  reviewsCount: false,
  reliableBusinessStatus: true
} as const;

export { normalizeName };
