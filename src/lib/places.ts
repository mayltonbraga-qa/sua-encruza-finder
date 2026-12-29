import { cachedStep, rebase, snapCenter, type CachedAnswer, type Deps } from "./crossings-cache";
import { formatDistance, haversine, type Crossing } from "./crossings";
import { runOverpass, type OsmElement } from "./overpass";

// "Pontos de força": places of nature and cemeteries, from OpenStreetMap. Pure TypeScript, no DOM.

export const PLACE_KINDS = ["cachoeira", "praia", "mina", "mata", "lago", "rio", "mangue", "cemiterio"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export interface PowerPlace {
  id: number; // OSM id, see placeId()
  lat: number;
  lng: number;
  kind: PlaceKind;
  name?: string;
  hours?: string; // opening_hours exactly as written in OSM
  distanceMeters?: number;
}

/** What the map, the detail sheet and the favorites can show. */
export type Spot = Crossing | PowerPlace;
export const isPlace = (s: Spot): s is PowerPlace => "kind" in s;
export const isPlaceKind = (v: string): v is PlaceKind => (PLACE_KINDS as readonly string[]).includes(v);

interface KindInfo {
  label: string;
  plural: string;
  none: string;
  color: string;
  colorDark: string;
  /** Most common link in Umbanda. It changes between traditions, and the screen says so. */
  orixa: string;
  /** Care with nature. Empty for cemeteries, which have their own text: see cemeteryCare(). */
  care: string[];
}

const OUT_OF_WATER = "Deixe a oferenda fora da água e da margem.";
const NO_CANDLES = "Não deixe vela acesa, principalmente perto das árvores.";
const TAKE_BACK = "Leve de volta tudo o que não se decompõe.";
export const ACCESS_NOTE = "Confira o acesso antes de ir: pode ser área particular ou parque com regras próprias.";

export const PLACE_INFO: Record<PlaceKind, KindInfo> = {
  cachoeira: { label: "Cachoeira", plural: "Cachoeiras próximas", none: "Nenhuma cachoeira registrada", color: "#2563EB", colorDark: "#7DA8FF", orixa: "Oxum", care: [TAKE_BACK, OUT_OF_WATER] },
  praia: { label: "Praia", plural: "Praias próximas", none: "Nenhuma praia registrada", color: "#0E7490", colorDark: "#4CC3DC", orixa: "Iemanjá", care: [TAKE_BACK, "Traga de volta frascos, espelhos e garrafas."] },
  mina: { label: "Mina de água", plural: "Minas de água próximas", none: "Nenhuma mina de água registrada", color: "#0284A8", colorDark: "#55C7E8", orixa: "Oxum", care: [TAKE_BACK, OUT_OF_WATER, "A água pode não ser própria para beber."] },
  mata: { label: "Mata", plural: "Matas próximas", none: "Nenhuma mata com nome registrada", color: "#15803D", colorDark: "#5CCB84", orixa: "Oxóssi", care: [TAKE_BACK, NO_CANDLES] },
  lago: { label: "Lago e lagoa", plural: "Lagos e lagoas próximos", none: "Nenhum lago com nome registrado", color: "#4F46A5", colorDark: "#A8A1F5", orixa: "Nanã", care: [TAKE_BACK, OUT_OF_WATER] },
  rio: { label: "Rio", plural: "Rios próximos", none: "Nenhum rio com nome registrado", color: "#1E40AF", colorDark: "#8FAEFF", orixa: "Oxum", care: [TAKE_BACK, OUT_OF_WATER] },
  mangue: { label: "Mangue", plural: "Mangues próximos", none: "Nenhum mangue registrado", color: "#4D7C0F", colorDark: "#A5CC5B", orixa: "Nanã", care: [TAKE_BACK, "Não corte nem pise nas raízes."] },
  cemiterio: { label: "Cemitério", plural: "Cemitérios próximos", none: "Nenhum cemitério registrado", color: "#44403C", colorDark: "#D6D0CA", orixa: "Omolu e Obaluaê", care: [] },
};

/** Name used where the distance would soon be wrong: favorites, sharing. */
export const placeName = (p: Pick<PowerPlace, "kind" | "name">) => p.name?.trim() || PLACE_INFO[p.kind].label;
/** Name on screen. A place OSM knows only by position is told apart by its distance: "Mina de água · 606 m". */
export function placeTitle(p: Pick<PowerPlace, "kind" | "name" | "distanceMeters">): string {
  return p.name?.trim() || p.distanceMeters == null ? placeName(p) : `${placeName(p)} · ${formatDistance(p.distanceMeters)}`;
}

const DAYS: Record<string, string> = { Mo: "seg", Tu: "ter", We: "qua", Th: "qui", Fr: "sex", Sa: "sáb", Su: "dom", PH: "feriados" };

/** "Mo-Su 07:00-17:00" -> "seg a dom, 07:00 às 17:00". Null for anything but simple hours: better none than wrong. */
export function formatHours(raw: string | undefined): string | null {
  if (!raw) return null;
  if (raw.trim() === "24/7") return "todos os dias, 24 horas";
  const day = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)";
  const rule = new RegExp(`^(?:(${day}(?:-${day})?(?:,\\s?${day}(?:-${day})?)*)\\s+)?(\\d{2}:\\d{2})-(\\d{2}:\\d{2})$`);
  const parts = raw.split(";").map((r) => r.trim()).filter(Boolean).map((r) => {
    const m = r.match(rule);
    if (!m) return null;
    const days = m[1]?.replace(/,\s?/g, ", ").replace(/-/g, " a ").replace(/Mo|Tu|We|Th|Fr|Sa|Su|PH/g, (d) => DAYS[d]) ?? "todos os dias";
    return `${days}, ${m[2]} às ${m[3]}`;
  });
  return parts.length > 0 && parts.every(Boolean) ? parts.join("; ") : null;
}

/** Showing a cemetery on the map is not a permission: this text says so before the route button. */
export const CEMETERY_NOTICE = "O app só mostra onde o cemitério fica. Isso não quer dizer que oferendas sejam permitidas nele.";

export function cemeteryCare(hours?: string): string[] {
  const open = formatHours(hours);
  return [
    open
      ? `Horário informado no mapa: ${open}. Confirme com a administração antes de ir.`
      : "Vá somente no horário de visita. Confirme com a administração antes de ir.",
    "Pergunte à administração se oferendas e velas são permitidas, e em qual lugar.",
    "Respeite os túmulos, os velórios e as famílias. Não mexa nem deixe nada no túmulo de outra pessoa.",
    "Siga as orientações dos funcionários e recolha tudo o que levar.",
  ];
}

export const PLACE_RADII = [5000, 10000, 20000] as const;
/** Kept per kind, so hundreds of rivers or mangrove patches never hide the only waterfall. */
const MAX_PER_KIND = 60;
const MAX_PLACES = PLACE_KINDS.length * MAX_PER_KIND;

type LatLng = { lat: number; lng: number };

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

const NOT_A_LAKE = "^(river|canal|stream|stream_pool|reservoir|basin|wastewater|ditch|moat|lock|fountain|reflecting_pool|fish_pass|pool)$";

export function buildPlacesQuery(center: LatLng, radiusMeters: number): string {
  const r = Math.round(radiusMeters);
  const near = `(around:${r},${center.lat},${center.lng})`;
  const open = '["access"!~"^(private|no)$"]';
  // Only the part of long rivers and big forests inside the search box is downloaded.
  const dLat = r / 110540;
  const dLng = r / (111320 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2));
  const box = [center.lat - dLat, center.lng - dLng, center.lat + dLat, center.lng + dLng].map((v) => v.toFixed(5)).join(",");
  // Beaches, woods, lakes and rivers need a name: unnamed ones are mostly sand courts, plots and farm ponds.
  return `[out:json][timeout:25];
(
nwr["waterway"="waterfall"]${open}${near};
nwr["natural"="spring"]${open}${near};
nwr["natural"="beach"]["name"]${open}${near};
nwr["natural"="wood"]["name"]${open}${near};
nwr["landuse"="forest"]["name"]${open}${near};
nwr["natural"="water"]["name"]["water"!~"${NOT_A_LAKE}"]${open}${near};
way["waterway"="river"]["name"]["tunnel"!~"."]${near};
nwr["wetland"="mangrove"]${open}${near};
nwr["landuse"="cemetery"]${open}${near};
nwr["amenity"="grave_yard"]${open}${near};
);
out geom(${box}) qt;`;
}

// ---------------------------------------------------------------------------
// Reading the answer
// ---------------------------------------------------------------------------

export function kindOf(tags: Record<string, string> = {}): PlaceKind | null {
  if (tags.waterway === "waterfall") return "cachoeira";
  if (tags.landuse === "cemetery" || tags.amenity === "grave_yard") {
    return tags.cemetery === "pet" || /\b(animal|animais|pet|pets)\b/i.test(tags.name ?? "") ? null : "cemiterio";
  }
  if (tags.wetland === "mangrove") return "mangue";
  if (tags.natural === "spring") return "mina";
  if (tags.natural === "beach") return "praia";
  if (tags.waterway === "river") return "rio";
  if (tags.natural === "water") return "lago";
  if (tags.natural === "wood" || tags.landuse === "forest") return "mata";
  return null;
}

/** One number for nodes, ways and relations, whose OSM ids overlap. Favorites and reviews are stored by it. */
export function placeId(type: OsmElement["type"], id: number): number {
  return id + (type === "way" ? 1e14 : type === "relation" ? 2e14 : 0);
}

/** Lines of the element; a gap (point outside the box) splits a line. */
function linesOf(el: OsmElement): LatLng[][] {
  const lines: LatLng[][] = [];
  const add = (geometry?: Array<{ lat: number; lon: number } | null>) => {
    let line: LatLng[] = [];
    for (const g of geometry ?? []) {
      if (g) line.push({ lat: g.lat, lng: g.lon });
      else if (line.length) { lines.push(line); line = []; }
    }
    if (line.length) lines.push(line);
  };
  add(el.geometry);
  for (const m of el.members ?? []) {
    add(m.geometry);
    if (m.lat != null && m.lon != null) lines.push([{ lat: m.lat, lng: m.lon }]);
  }
  if (el.lat != null && el.lon != null) lines.push([{ lat: el.lat, lng: el.lon }]);
  return lines;
}

/** The point of the lines closest to `from`: a river or a beach is as near as its nearest bank. */
export function nearestPoint(lines: LatLng[][], from: LatLng): LatLng | null {
  const kx = 111320 * Math.cos((from.lat * Math.PI) / 180);
  const ky = 110540;
  let best: LatLng | null = null;
  let bestD = Infinity;
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const a = line[i];
      const b = line[i + 1] ?? a;
      const ax = (a.lng - from.lng) * kx, ay = (a.lat - from.lat) * ky;
      const dx = (b.lng - a.lng) * kx, dy = (b.lat - a.lat) * ky;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < bestD) {
        bestD = d;
        best = { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
      }
    }
  }
  return best;
}

function middle(lines: LatLng[][]): LatLng | null {
  const all = lines.flat();
  if (all.length === 0) return null;
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return { lat: mid(all.map((p) => p.lat)), lng: mid(all.map((p) => p.lng)) };
}

/** Pieces of the same place, by kind: the same name this close is one place drawn in parts. */
const SAME_NAME_M = 1000;
const SAME_UNNAMED_M: Partial<Record<PlaceKind, number>> = { mangue: 1000, cemiterio: 100, mina: 20, cachoeira: 20 };

const nameKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function readPlaces(elements: OsmElement[], center: LatLng, radiusMeters: number): PowerPlace[] {
  const found: Array<PowerPlace & { distanceMeters: number }> = [];
  for (const el of elements) {
    const kind = kindOf(el.tags);
    if (!kind) continue;
    const lines = linesOf(el);
    // A cemetery is reached by its gate, not its nearest wall: use the middle and let the route find it.
    const point = kind === "cemiterio" ? middle(lines) : nearestPoint(lines, center);
    if (!point) continue;
    const distanceMeters = haversine(center, point);
    if (distanceMeters > radiusMeters) continue;
    const name = el.tags?.name?.trim();
    const hours = el.tags?.opening_hours?.trim();
    found.push({ id: placeId(el.type, el.id), ...point, kind, ...(name && { name }), ...(hours && { hours: hours.slice(0, 120) }), distanceMeters });
  }
  found.sort((a, b) => a.distanceMeters - b.distanceMeters);

  // Nearest first, so the piece that stays is the closest one.
  const kept: typeof found = [];
  const perKind = new Map<PlaceKind, typeof found>();
  for (const p of found) {
    const same = perKind.get(p.kind) ?? [];
    perKind.set(p.kind, same);
    const repeated = same.some((k) => {
      if (p.name && k.name) return nameKey(p.name) === nameKey(k.name) && (p.kind === "rio" || haversine(p, k) <= SAME_NAME_M);
      return !p.name && !k.name && haversine(p, k) <= (SAME_UNNAMED_M[p.kind] ?? 0);
    });
    if (repeated || same.length >= MAX_PER_KIND) continue;
    same.push(p);
    kept.push(p);
  }
  return kept.map(({ distanceMeters: _d, ...p }) => p);
}

export async function fetchPlaces(center: LatLng, radiusMeters: number): Promise<PowerPlace[]> {
  return readPlaces(await runOverpass(buildPlacesQuery(center, radiusMeters)), center, radiusMeters);
}

// ---------------------------------------------------------------------------
// Cache: same grid and expiry as the crossings, other keys. Change the prefix when the rules above change.
// ---------------------------------------------------------------------------

export function placesKey(snapped: LatLng, radius: number): string {
  return `p1:${snapped.lat.toFixed(4)}:${snapped.lng.toFixed(4)}:${radius}`;
}

export function snapPlaceRadius(radius: number): number {
  return PLACE_RADII.find((r) => radius <= r) ?? PLACE_RADII[PLACE_RADII.length - 1];
}

export function getPlacesCached(deps: Deps<PowerPlace>, center: LatLng, radius: number): Promise<CachedAnswer<PowerPlace>> {
  return cachedStep({ ...deps, finalLimit: MAX_PLACES }, center, snapPlaceRadius(radius), placesKey);
}

/** Last answer stored for this place, at any age. */
export async function peekPlaces(store: Deps<PowerPlace>["store"], center: LatLng, radius: number): Promise<PowerPlace[] | null> {
  const cached = await store.get(placesKey(snapCenter(center), radius)).catch(() => null);
  return cached && cached.payload.length > 0 ? rebase(cached.payload, center, radius, MAX_PLACES) : null;
}

export function countKinds(places: PowerPlace[]): Record<PlaceKind, number> {
  const out = Object.fromEntries(PLACE_KINDS.map((k) => [k, 0])) as Record<PlaceKind, number>;
  for (const p of places) out[p.kind]++;
  return out;
}
