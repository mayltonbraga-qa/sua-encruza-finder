import { createServerFn } from "@tanstack/react-start";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";

function authHeaders() {
  const lk = process.env.LOVABLE_API_KEY;
  const gk = process.env.GOOGLE_MAPS_API_KEY;
  if (!lk || !gk) throw new Error("Credenciais do Google Maps ausentes");
  return { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };
}

export const reverseGeocode = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lng: number }) => ({
    lat: Number(d.lat),
    lng: Number(d.lng),
  }))
  .handler(async ({ data }) => {
    try {
      const url = `${GATEWAY}/maps/api/geocode/json?latlng=${data.lat},${data.lng}&language=pt-BR`;
      const res = await fetch(url, { headers: authHeaders() });
      if (!res.ok) return { address: null as string | null };
      const json = (await res.json()) as { results?: Array<{ formatted_address: string }> };
      return { address: json.results?.[0]?.formatted_address ?? null };
    } catch {
      return { address: null as string | null };
    }
  });

export const geocode = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => ({ q: String(d.q ?? "").slice(0, 200) }))
  .handler(async ({ data }) => {
    if (!data.q.trim()) return { lat: null, lng: null, formatted: null };
    const url = `${GATEWAY}/maps/api/geocode/json?address=${encodeURIComponent(data.q)}&language=pt-BR&region=br`;
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) return { lat: null, lng: null, formatted: null };
    const json = (await res.json()) as {
      results?: Array<{ formatted_address: string; geometry: { location: { lat: number; lng: number } } }>;
    };
    const r = json.results?.[0];
    if (!r) return { lat: null, lng: null, formatted: null };
    return { lat: r.geometry.location.lat, lng: r.geometry.location.lng, formatted: r.formatted_address };
  });
