// The last position the user was at (GPS or a searched address), kept ONLY on the device
// (localStorage). Used to open the map in the right place when GPS is not available.
// Pure: takes the storage as an argument, so it can be tested.

const KEY = "se.lastCenter";

/** Where a position came from. "ultima": a GPS position kept from an earlier visit. */
export type Origin = { from: "gps" } | { from: "ultima" } | { from: "busca"; label: string };

export interface Center {
  lat: number;
  lng: number;
  /** Missing when it is not known (saved by an older version, or a link without a name). */
  origin?: Origin;
}

/** What the distances on screen are measured from. */
export function describeOrigin(origin: Origin | undefined): string {
  if (origin?.from === "gps") return "Distâncias a partir da sua localização";
  if (origin?.from === "ultima") return "Distâncias a partir da sua última localização salva, não de onde você está agora";
  if (origin?.from === "busca") return `Distâncias a partir de ${origin.label} (busca)`;
  return "Distâncias a partir do ponto marcado no mapa";
}

function parseOrigin(v: unknown): Origin | undefined {
  const o = v as { from?: unknown; label?: unknown } | null | undefined;
  if (o?.from === "gps" || o?.from === "ultima") return { from: "ultima" }; // read later: the person may have moved
  if (o?.from === "busca" && typeof o.label === "string" && o.label) return { from: "busca", label: o.label.slice(0, 200) };
  return undefined;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function parseCenter(raw: string | null): Center | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { lat?: unknown; lng?: unknown; origin?: unknown };
    const lat = Number(v.lat);
    const lng = Number(v.lng);
    if (typeof v.lat === "boolean" || typeof v.lng === "boolean") return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    const origin = parseOrigin(v.origin);
    return { lat, lng, ...(origin && { origin }) };
  } catch {
    return null;
  }
}

export function loadCenter(storage: StorageLike): Center | null {
  try {
    return parseCenter(storage.getItem(KEY));
  } catch {
    return null; // storage blocked (private mode, etc.)
  }
}

export function saveCenter(storage: StorageLike, c: Center): void {
  try {
    storage.setItem(KEY, JSON.stringify({ lat: c.lat, lng: c.lng, origin: c.origin }));
  } catch {
    /* storage blocked: nothing to do */
  }
}
