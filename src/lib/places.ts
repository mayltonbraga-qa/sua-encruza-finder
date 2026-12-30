import { haversine, type Crossing } from "./crossings";

// "Pontos de força": places of nature and cemeteries, from OpenStreetMap. Pure TypeScript, no DOM.
// The data is a copy kept in public/places (see place-tiles.ts): the public map servers are too slow for it.

export const PLACE_KINDS = ["cachoeira", "praia", "mina", "mata", "lago", "rio", "mangue", "cemiterio", "pedreira"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export interface PowerPlace {
  id: number; // OSM id; ways + 1e14 and relations + 2e14, because their numbers overlap (scripts/build-places.py)
  lat: number;
  lng: number;
  kind: PlaceKind;
  name?: string;
  hours?: string; // opening_hours exactly as written in OSM
  near?: string; // "4,5 km a oeste de Porto Belo": tells quarries without a name apart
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
  pedreira: { label: "Pedreira", plural: "Pedreiras próximas", none: "Nenhuma pedreira registrada", color: "#7C4A2D", colorDark: "#D9A283", orixa: "Xangô", care: [
    "Não chegue perto da beira nem da base do paredão: pedras podem cair.",
    "Havendo cerca, máquinas ou aviso de detonação, não entre.",
    "Não entre na água acumulada: pode ser funda e ter pedras escondidas.",
    TAKE_BACK, "Não deixe vela acesa, principalmente perto do mato seco.",
  ] },
};

/** Name used where the distance would soon be wrong: favorites, sharing. */
export const placeName = (p: Pick<PowerPlace, "kind" | "name">) => p.name?.trim() || PLACE_INFO[p.kind].label;
/** Name on screen. A place OSM knows only by position gets its district, once known: "Mangue em Guaratiba". */
export function placeTitle(p: Pick<PowerPlace, "kind" | "name">, area?: string | null): string {
  const district = area?.includes(", ") ? area.slice(0, area.lastIndexOf(", ")) : null; // "Guaratiba, Rio de Janeiro - RJ"
  return p.name?.trim() || !district ? placeName(p) : `${placeName(p)} em ${district}`;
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

/** A straight line farther than this is no walk. */
export const WALK_MAX_M = 3000;

/**
 * Google Maps directions. The walking mode is asked for only when the person is known to be close:
 * `fromPerson` is the distance from their GPS position, missing when it is not known. Otherwise Google Maps chooses.
 */
export function directionsUrl(to: LatLng, fromPerson?: number): string {
  const walk = fromPerson != null && fromPerson <= WALK_MAX_M ? "&travelmode=walking" : "";
  return `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}${walk}`;
}

/** Showing a cemetery on the map is not a permission: this text says so before the route button. */
export const CEMETERY_NOTICE = "O app só mostra onde o cemitério fica. Isso não quer dizer que oferendas sejam permitidas nele.";

/** Shown before the route button too: many quarries are working ones, and most are private. */
export const QUARRY_NOTICE = "Pode ser uma pedreira em atividade ou área particular. O app só mostra onde ela fica: entre apenas com autorização.";
export const QUARRY_UNKNOWN = "O mapa não traz o nome deste lugar e pode ser outro tipo de escavação. Confira antes de ir.";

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

type LatLng = { lat: number; lng: number };

/** A place as stored: every line or point it is made of. */
export interface StoredPlace {
  id: number;
  kind: PlaceKind;
  name?: string;
  hours?: string;
  near?: string;
  lines: LatLng[][];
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

/** Pieces of the same place, by kind: the same name this close is one place drawn in parts. */
const SAME_NAME_M = 1000;
const SAME_UNNAMED_M: Partial<Record<PlaceKind, number>> = { mangue: 1000, pedreira: 300, cemiterio: 100, mina: 20, cachoeira: 20 };

const nameKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Places within the radius, nearest first, measured from the person to the closest bank, edge or point. */
export function nearestPlaces(stored: Iterable<StoredPlace>, center: LatLng, radiusMeters: number): PowerPlace[] {
  const found: Array<PowerPlace & { distanceMeters: number }> = [];
  for (const { lines, ...place } of stored) {
    const point = nearestPoint(lines, center);
    if (!point) continue;
    const distanceMeters = haversine(center, point);
    if (distanceMeters <= radiusMeters) found.push({ ...place, ...point, distanceMeters });
  }
  found.sort((a, b) => a.distanceMeters - b.distanceMeters);

  // Nearest first, so the piece that stays is the closest one.
  const kept: typeof found = [];
  const perKind = new Map<PlaceKind, typeof found>();
  for (const p of found) {
    const same = perKind.get(p.kind) ?? [];
    perKind.set(p.kind, same);
    const repeated = same.some((k) => {
      if (k.id === p.id) return true; // the same place, cut in two by the edge of a file
      if (p.name && k.name) return nameKey(p.name) === nameKey(k.name) && (p.kind === "rio" || haversine(p, k) <= SAME_NAME_M);
      return !p.name && !k.name && haversine(p, k) <= (SAME_UNNAMED_M[p.kind] ?? 0);
    });
    if (repeated || same.length >= MAX_PER_KIND) continue;
    same.push(p);
    kept.push(p);
  }
  return kept;
}

export function countKinds(places: PowerPlace[]): Record<PlaceKind, number> {
  const out = Object.fromEntries(PLACE_KINDS.map((k) => [k, 0])) as Record<PlaceKind, number>;
  for (const p of places) out[p.kind]++;
  return out;
}
