// Talks to the Google Geocoding API through the Lovable gateway. Runs on the server only.
// "No such address" and "the provider failed" are different answers, and every failure is logged:
// they used to look the same, so an outage appeared on screen as "Endereço não encontrado".
import { parseSearchCity, type AddressComponent } from "./geocode-utils";

const GEOCODE_URL = "https://connector-gateway.lovable.dev/google_maps/maps/api/geocode/json";
const TIMEOUT_MS = 10_000;
const MAX_LOG_DETAIL = 300;

export interface GeocodeResult {
  formatted_address: string;
  address_components?: AddressComponent[];
  geometry: { location: { lat: number; lng: number } };
}

export interface GeocodeDeps {
  env: Record<string, string | undefined>;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  log: (message: string) => void;
}

const serverDeps = (): GeocodeDeps => ({
  env: process.env,
  fetch: (url, init) => fetch(url, init),
  log: (message) => console.error(message),
});

/** `ok: true` with an empty list means the provider answered that there is no such place. */
export type GeocoderAnswer = { ok: true; results: GeocodeResult[] } | { ok: false };

export async function askGoogleGeocoder(
  query: { address: string; region?: string } | { latlng: string },
  deps: GeocodeDeps = serverDeps(),
): Promise<GeocoderAnswer> {
  const lovableKey = deps.env["LOVABLE_API_KEY"];
  const googleKey = deps.env["GOOGLE_MAPS_API_KEY"];

  /** Logs the reason without the keys or what the person searched for. */
  const fail = (what: string, detail = ""): GeocoderAnswer => {
    const place = "address" in query ? query.address : query.latlng;
    let safe = detail;
    for (const secret of [lovableKey, googleKey, place, encodeURIComponent(place)]) {
      if (secret) safe = safe.replaceAll(secret, "[oculto]");
    }
    safe = safe.replace(/AIza[\w-]+/g, "[oculto]").replace(/\s+/g, " ").trim().slice(0, MAX_LOG_DETAIL);
    deps.log(`[geocode] ${what}${safe ? `: ${safe}` : ""}`);
    return { ok: false };
  };

  if (!lovableKey || !googleKey) {
    const missing = [!lovableKey && "LOVABLE_API_KEY", !googleKey && "GOOGLE_MAPS_API_KEY"].filter(Boolean);
    return fail(`variável ausente no servidor: ${missing.join(", ")}`);
  }

  try {
    const res = await deps.fetch(`${GEOCODE_URL}?${new URLSearchParams({ ...query, language: "pt-BR" })}`, {
      headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": googleKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await res.text();
    if (!res.ok) return fail(`HTTP ${res.status}`, body);

    let json: { status?: string; error_message?: string; results?: GeocodeResult[] };
    try {
      json = JSON.parse(body);
    } catch {
      return fail(`HTTP ${res.status} sem JSON`, body);
    }
    // Google reports its own refusals (key, quota, billing) inside an HTTP 200.
    if (json?.status === "ZERO_RESULTS") return { ok: true, results: [] };
    if (json?.status !== "OK" || !json.results?.length) {
      return fail(`HTTP ${res.status}, status ${json?.status ?? "ausente"}`, json?.error_message ?? "");
    }
    return { ok: true, results: json.results };
  } catch (e) {
    return fail("sem resposta do provedor", e instanceof Error ? `${e.name}: ${e.message}` : String(e));
  }
}

/** Address search. `status` tells the screen which message to show. */
export async function geocodeAddress(text: string, deps?: GeocodeDeps) {
  const empty = { lat: null, lng: null, formatted: null, municipality: null };
  if (!text.trim()) return { status: "not_found" as const, ...empty };
  const answer = await askGoogleGeocoder({ address: text, region: "br" }, deps);
  if (!answer.ok) return { status: "unavailable" as const, ...empty };
  const first = answer.results[0];
  if (!first) return { status: "not_found" as const, ...empty };
  return {
    status: "ok" as const,
    lat: first.geometry.location.lat,
    lng: first.geometry.location.lng,
    formatted: first.formatted_address,
    municipality: parseSearchCity(first.address_components),
  };
}
