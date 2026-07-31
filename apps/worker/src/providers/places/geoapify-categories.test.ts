import { describe, expect, it } from "vitest";
import {
  DEFAULT_GEOAPIFY_CATEGORIES,
  mapNicheToGeoapifyCategories
} from "./geoapify-categories.js";

describe("mapNicheToGeoapifyCategories", () => {
  it("mapeia nichos conhecidos para categorias específicas", () => {
    expect(mapNicheToGeoapifyCategories("Clínicas odontológicas")).toContain(
      "healthcare.dentist"
    );
    expect(mapNicheToGeoapifyCategories("Salões de beleza")).toContain(
      "service.beauty"
    );
    expect(mapNicheToGeoapifyCategories("Restaurantes")).toContain(
      "catering.restaurant"
    );
    expect(mapNicheToGeoapifyCategories("Lojas de móveis")).toContain(
      "commercial.furniture_and_interior"
    );
    expect(mapNicheToGeoapifyCategories("Imobiliárias")).toContain("office");
  });

  it("ignora acentuação e caixa", () => {
    expect(mapNicheToGeoapifyCategories("CLINICA ODONTOLOGICA")).toContain(
      "healthcare.dentist"
    );
    expect(mapNicheToGeoapifyCategories("saloes de beleza")).toContain(
      "service.beauty"
    );
  });

  it("considera também as palavras-chave", () => {
    const categories = mapNicheToGeoapifyCategories("Serviços", ["dentista"]);
    expect(categories).toContain("healthcare.dentist");
  });

  it("acumula categorias quando várias regras casam", () => {
    const categories = mapNicheToGeoapifyCategories("Clínica de estética");
    expect(categories).toEqual(
      expect.arrayContaining(["healthcare.clinic_or_praxis", "service.beauty"])
    );
  });

  it("usa o fallback amplo-mas-limitado para nichos não mapeados", () => {
    expect(mapNicheToGeoapifyCategories("Torneiros mecânicos de precisão")).toEqual(
      DEFAULT_GEOAPIFY_CATEGORIES
    );
  });

  it("não confunde 'barbearia' com 'bar' (palavra curta dentro de palavra maior)", () => {
    const categories = mapNicheToGeoapifyCategories("Barbearia");
    expect(categories).toContain("service.beauty");
    expect(categories).not.toContain("catering.bar");
    expect(categories).not.toContain("catering.pub");
  });

  it("ainda mapeia 'bar' de verdade quando é a palavra inteira", () => {
    expect(mapNicheToGeoapifyCategories("Bares e pubs")).toEqual(
      expect.arrayContaining(["catering.bar", "catering.pub"])
    );
  });

  it("não deixa palavras curtas casarem dentro de palavras não relacionadas", () => {
    // "spa" dentro de "espaço", "pub" dentro de "publicidade",
    // "moda" dentro de "acomodação".
    expect(mapNicheToGeoapifyCategories("Espaço de coworking")).not.toContain(
      "service.beauty"
    );
    expect(mapNicheToGeoapifyCategories("Agência de publicidade")).not.toContain(
      "catering.pub"
    );
    expect(mapNicheToGeoapifyCategories("Acomodações")).not.toContain(
      "commercial.clothing"
    );
  });
});
