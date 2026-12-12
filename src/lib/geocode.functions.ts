import { createServerFn } from "@tanstack/react-start";
import { parseArea, parseSearchCity, type AddressComponent } from "./geocode-utils";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";

export const reverseGeocode = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lng: number }) => ({
    lat: Number(d.lat),
    lng: Number(d.lng),
  }))
  .handler(async ({ data }) => {
    const lk = process.env["LOVABLE_API_KEY"];
    const gk = process.env["GOOGLE_MAPS_API_KEY"];
    const headers = lk && gk ? { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk } : null;
    const empty = { address: null as string | null, area: null as string | null, municipality: null as ReturnType<typeof parseSearchCity> };
    if (!headers) return empty;
    try {
      const url = `${GATEWAY}/maps/api/geocode/json?latlng=${data.lat},${data.lng}&language=pt-BR`;
      const res = await fetch(url, { headers });
      if (!res.ok) return empty;
      const json = (await res.json()) as {
        results?: Array<{ formatted_address: string; address_components?: AddressComponent[] }>;
      };
      const first = json.results?.[0];
      return {
        address: first?.formatted_address ?? null,
        // "Bairro, Cidade - UF": the house number Google guesses near a crossing is not reliable.
        area: parseArea(first?.address_components),
        municipality: parseSearchCity(first?.address_components),
      };
    } catch {
      return empty;
    }
  });

export const geocode = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => ({ q: String(d.q ?? "").slice(0, 200) }))
  .handler(async ({ data }) => {
    const lk = process.env["LOVABLE_API_KEY"];
    const gk = process.env["GOOGLE_MAPS_API_KEY"];
    const headers = lk && gk ? { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk } : null;
    if (!headers) return { lat: null, lng: null, formatted: null, municipality: null };
    if (!data.q.trim()) return { lat: null, lng: null, formatted: null, municipality: null };
    const url = `${GATEWAY}/maps/api/geocode/json?address=${encodeURIComponent(data.q)}&language=pt-BR&region=br`;
    const res = await fetch(url, { headers });
    if (!res.ok) return { lat: null, lng: null, formatted: null, municipality: null };
    const json = (await res.json()) as {
      results?: Array<{ formatted_address: string; address_components?: AddressComponent[]; geometry: { location: { lat: number; lng: number } } }>;
    };
    const r = json.results?.[0];
    if (!r) return { lat: null, lng: null, formatted: null, municipality: null };
    return { lat: r.geometry.location.lat, lng: r.geometry.location.lng, formatted: r.formatted_address, municipality: parseSearchCity(r.address_components) };
  });
