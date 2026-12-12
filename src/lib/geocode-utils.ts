// Pure helper: turns Google address_components into "Bairro, Cidade - UF" (no house number).
export interface AddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

// Only structured administrative fields: never derive analytics from an address or query.
export function parseSearchCity(components: AddressComponent[] | undefined): { city: string; state: string; country: string } | null {
  const find = (type: string) => components?.find((c) => c.types.includes(type));
  const city = (find("administrative_area_level_2") ?? find("locality"))?.long_name.trim();
  const state = find("administrative_area_level_1")?.short_name.trim();
  const country = find("country")?.short_name.trim().toUpperCase();
  if (!city || city.length > 100 || !state || state.length > 100 || !country || !/^[A-Z]{2}$/.test(country)) return null;
  return { city, state, country };
}

export function parseArea(components: AddressComponent[] | undefined): string | null {
  if (!components?.length) return null;
  const find = (...types: string[]) => components.find((c) => types.some((t) => c.types.includes(t)));
  const hood = find("sublocality_level_1", "sublocality", "neighborhood")?.long_name;
  const city = find("administrative_area_level_2", "locality")?.long_name;
  const uf = find("administrative_area_level_1")?.short_name;
  const place = city && uf ? `${city} - ${uf}` : (city ?? uf);
  const parts = [hood, place].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
