export type CrossingType = "cruz" | "t" | "multipla";

export type Traffic = "baixa" | "media" | "alta";

export interface Crossing {
  id: number; // OSM node id (smallest id when several nodes were merged into one crossing)
  lat: number;
  lng: number;
  type: CrossingType;
  degree: number; // number of distinct roads (arms) leaving the crossing
  streets: string[];
  distanceMeters?: number;
  isolated?: boolean; // traffic === "baixa" (kept for older code)
  traffic?: Traffic; // estimated from road types, NOT a real traffic count
  busyNearMeters?: number; // distance to the nearest busy road (only when one is close)
  roadClasses?: string[]; // OSM highway classes that meet here (residential, tertiary...)
  roundabout?: boolean; // part of a roundabout
  nearStreet?: string; // closest named street, only for crossings that have no name of their own
}

export function classifyDegree(degree: number): CrossingType {
  if (degree === 3) return "t";
  if (degree === 4) return "cruz";
  return "multipla";
}

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`;
}

/** A floor, not a route: the distance is a straight line, and streets are never shorter. */
export function formatWalkTime(m: number): string {
  const minutes = Math.max(1, Math.round(m / 80)); // ~4.8 km/h walking
  if (minutes < 60) return `a partir de ~${minutes}\u00a0min`;
  const h = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return `a partir de ~${h}h${rem ? `\u00a0${rem}min` : ""}`;
}

export const TYPE_LABEL: Record<CrossingType, string> = {
  cruz: "Encruzilhada em cruz",
  t: "Encruzilhada em T",
  multipla: "Cruzamento múltiplo",
};

export const TYPE_SHORT: Record<CrossingType, string> = {
  cruz: "Cruz (4 vias)",
  t: "T (3 vias)",
  multipla: "Múltiplas saídas",
};

export const TRAFFIC_LABEL: Record<Traffic, string> = {
  baixa: "Baixo",
  media: "Médio",
  alta: "Alto",
};

const collator = new Intl.Collator("pt-BR");

/**
 * The identity of a crossing is the streets that meet there ("Rua A × Rua B"), NOT a house
 * number: a street address near the point is arbitrary and changes between sources.
 * Sorted, so the same crossing always gets the same title.
 */
const UNNAMED_LEG: Record<string, string> = {
  track: "estrada de terra",
  service: "via de serviço",
  living_street: "rua sem nome",
  residential: "rua sem nome",
  unclassified: "rua sem nome",
};
// smallest first: the unnamed leg of a crossing is usually the minor road
const MINOR_FIRST = ["track", "service", "living_street", "unclassified", "residential", "road", "tertiary", "secondary", "primary", "trunk"];

/** What to call the leg that has no name: "estrada de terra", "via de serviço", "rua sem nome"... */
export function unnamedLegLabel(roadClasses?: string[]): string {
  if (!roadClasses?.length) return "via sem nome";
  const minor = [...roadClasses].sort((a, b) => MINOR_FIRST.indexOf(a) - MINOR_FIRST.indexOf(b))[0];
  return minor ? (UNNAMED_LEG[minor] ?? "via sem nome") : "via sem nome";
}

export function crossingTitle(c: Pick<Crossing, "streets" | "nearStreet" | "roadClasses">): string {
  const names = [...new Set(c.streets.map((s) => s.trim()).filter(Boolean))].sort(collator.compare);
  if (names.length === 0) return c.nearStreet ? `Cruzamento sem nome · perto de ${c.nearStreet}` : "Cruzamento sem nome";
  if (names.length === 1) return `${names[0]} × ${unnamedLegLabel(c.roadClasses)}`;
  if (names.length === 2) return `${names[0]} × ${names[1]}`;
  return `${names[0]} × ${names[1]} +${names.length - 2}`;
}

/** "500 m", "1 km", "2,5 km" (Brazilian decimal comma, no trailing zeros). */
export function formatRadius(radiusMeters: number): string {
  if (radiusMeters < 1000) return `${Math.round(radiusMeters)} m`;
  return `${String(Math.round(radiusMeters / 100) / 10).replace(".", ",")} km`;
}

/** Feedback after a search: "12 encruzilhadas encontradas em até 1 km". */
export function formatFound(count: number, radiusMeters: number): string {
  const noun = count === 1 ? "encruzilhada encontrada" : "encruzilhadas encontradas";
  return `${count} ${noun} em até ${formatRadius(radiusMeters)}`;
}
