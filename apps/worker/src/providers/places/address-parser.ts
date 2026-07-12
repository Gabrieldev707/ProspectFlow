export interface GoogleAddressComponent {
  longText?: string;
  shortText?: string;
  types?: string[];
}

export interface ParsedAddress {
  district: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  route: string | null;
  streetNumber: string | null;
  streetAddress: string | null;
}

function componentOf(
  components: GoogleAddressComponent[] | undefined,
  types: string[],
  preferShort = false
): string | null {
  for (const type of types) {
    const component = components?.find((entry) => entry.types?.includes(type));
    const value = preferShort
      ? component?.shortText ?? component?.longText
      : component?.longText ?? component?.shortText;
    if (value?.trim()) return value.trim();
  }
  return null;
}

export function parseGoogleAddressComponents(
  components: GoogleAddressComponent[] | undefined
): ParsedAddress {
  const route = componentOf(components, ["route"]);
  const streetNumber = componentOf(components, ["street_number"]);

  return {
    district: componentOf(components, [
      "neighborhood",
      "sublocality_level_1",
      "sublocality",
      "sublocality_level_2"
    ]),
    city: componentOf(components, [
      "administrative_area_level_2",
      "locality",
      "postal_town"
    ]),
    state: componentOf(components, ["administrative_area_level_1"], true),
    country: componentOf(components, ["country"]),
    postalCode: componentOf(components, ["postal_code"]),
    route,
    streetNumber,
    streetAddress: route ? [route, streetNumber].filter(Boolean).join(", ") : null
  };
}
