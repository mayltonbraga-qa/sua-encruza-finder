import { haversine, type Crossing } from "./crossings";

// Pure logic (no framework, no database client): easy to test and reusable in
// the React Native app. The server function plugs in the real store/fetcher.

export const ALLOWED_RADII = [500, 1000, 5000] as const;
/** Grid cell size in degrees (~275 m). Nearby users share one cached query. */
export const GRID_DEG = 0.0025;
/** Larger than the farthest a point can be from its cell center (~200 m). */
export const SNAP_MARGIN_M = 220;
/** Candidates kept per cached query (final list is trimmed to FINAL_LIMIT). */
export const CACHE_LIMIT = 400;
export const FINAL_LIMIT = 200;

const DAY = 24 * 60 * 60 * 1000;
export const TTL_MS = 30 * DAY; // roads rarely change
export const TTL_EMPTY_MS = 1 * DAY; // an empty answer may be a glitch: retry sooner

type LatLng = { lat: number; lng: number };

export function snapRadius(radius: number): number {
  return ALLOWED_RADII.reduce((best, r) => (Math.abs(r - radius) < Math.abs(best - radius) ? r : best));
}

export function snapCenter(c: LatLng): LatLng {
  const snap = (v: number) => Math.round(Math.round(v / GRID_DEG) * GRID_DEG * 1e6) / 1e6;
  return { lat: snap(c.lat), lng: snap(c.lng) };
}

export function cacheKey(snapped: LatLng, radius: number): string {
  return `v2:${snapped.lat.toFixed(4)}:${snapped.lng.toFixed(4)}:${radius}`;
}

/** Recompute distances from the user's real position, drop what is outside the radius. */
export function rebase(crossings: Crossing[], center: LatLng, radius: number, limit = FINAL_LIMIT): Crossing[] {
  return crossings
    .map((c) => ({ ...c, distanceMeters: haversine(center, c) }))
    .filter((c) => c.distanceMeters <= radius)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export interface CacheStore {
  get(key: string): Promise<{ payload: Crossing[]; fetchedAt: number } | null>;
  set(key: string, payload: Crossing[]): Promise<void>;
}

export interface Deps {
  store: CacheStore;
  /** Fetches from Overpass around `center` (already snapped) with `radius`. */
  fetcher: (center: LatLng, radius: number, limit: number) => Promise<Crossing[]>;
  now?: () => number;
  log?: (msg: string, err?: unknown) => void;
}

export async function getCrossingsCached(
  deps: Deps,
  center: LatLng,
  radiusRequested: number,
): Promise<{ crossings: Crossing[]; source: "cache" | "overpass" | "stale-cache" }> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => {});
  const radius = snapRadius(radiusRequested);
  const snapped = snapCenter(center);
  const key = cacheKey(snapped, radius);

  // The cache must never break a search: any store error is treated as a miss.
  let cached: Awaited<ReturnType<CacheStore["get"]>> = null;
  try {
    cached = await deps.store.get(key);
  } catch (e) {
    log("cache read failed", e);
  }

  if (cached) {
    const ttl = cached.payload.length === 0 ? TTL_EMPTY_MS : TTL_MS;
    if (now() - cached.fetchedAt < ttl) {
      return { crossings: rebase(cached.payload, center, radius), source: "cache" };
    }
  }

  try {
    const fresh = await deps.fetcher(snapped, radius + SNAP_MARGIN_M, CACHE_LIMIT);
    try {
      await deps.store.set(key, fresh);
    } catch (e) {
      log("cache write failed", e);
    }
    return { crossings: rebase(fresh, center, radius), source: "overpass" };
  } catch (e) {
    // Overpass is down but we have an old answer: better than an error.
    if (cached) {
      log("overpass failed, serving stale cache", e);
      return { crossings: rebase(cached.payload, center, radius), source: "stale-cache" };
    }
    throw e;
  }
}
