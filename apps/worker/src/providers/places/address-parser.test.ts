import { describe, expect, it } from "vitest";
import { parseGoogleAddressComponents } from "./address-parser.js";

describe("parseGoogleAddressComponents", () => {
  it("extrai bairro, cidade, estado, CEP, logradouro e número", () => {
    const result = parseGoogleAddressComponents([
      { longText: "Avenida Paulista", types: ["route"] },
      { longText: "1000", types: ["street_number"] },
      { longText: "Bela Vista", types: ["neighborhood"] },
      { longText: "São Paulo", types: ["administrative_area_level_2"] },
      {
        longText: "São Paulo",
        shortText: "SP",
        types: ["administrative_area_level_1"]
      },
      { longText: "01310-100", types: ["postal_code"] },
      { longText: "Brasil", types: ["country"] }
    ]);

    expect(result).toEqual({
      district: "Bela Vista",
      city: "São Paulo",
      state: "SP",
      country: "Brasil",
      postalCode: "01310-100",
      route: "Avenida Paulista",
      streetNumber: "1000",
      streetAddress: "Avenida Paulista, 1000"
    });
  });

  it("usa sublocalidade como bairro, mas nunca inventa um valor", () => {
    expect(
      parseGoogleAddressComponents([
        { longText: "Moema", types: ["sublocality_level_1"] }
      ]).district
    ).toBe("Moema");
    expect(parseGoogleAddressComponents([]).district).toBeNull();
  });
});
