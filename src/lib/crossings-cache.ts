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

/**
 * The screen shows the FINAL_LIMIT nearest crossings. In a city those all fit well inside 1 km,
 * so a 5 km search asks for 1 km first and only widens when there are not enough: the whole
 * 5 km circle (~80 km² of streets) is too heavy for the public Overpass servers.
 */
const WIDE_STEPS = [1000, 2500, 5000] as const;
/** An expired copy is shown after waiting this long for a fresh answer. */
export const STALE_AFTER_MS = 8000;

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
  return `v5:${snapped.lat.toFixed(4)}:${snapped.lng.toFixed(4)}:${radius}`;
}

/** Recompute distances from the user's real position, drop what is outside the radius. */
export function rebase<T extends LatLng>(crossings: T[], center: LatLng, radius: number, limit = FINAL_LIMIT): Array<T & { distanceMeters: number }> {
  return crossings
    .map((c) => ({ ...c, distanceMeters: haversine(center, c) }))
    .filter((c) => c.distanceMeters <= radius)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export interface CacheStore<T = Crossing> {
  get(key: string): Promise<{ payload: T[]; fetchedAt: number } | null>;
  set(key: string, payload: T[]): Promise<void>;
}

export interface Deps<T = Crossing> {
  store: CacheStore<T>;
  /** Fetches from Overpass around `center` (already snapped) with `radius`. */
  fetcher: (center: LatLng, radius: number, limit: number) => Promise<T[]>;
  now?: () => number;
  log?: (msg: string, err?: unknown) => void;
  staleAfterMs?: number;
  /** Results returned at most (FINAL_LIMIT when absent). */
  finalLimit?: number;
}

/** Rejects when `promise` takes longer than `ms`. The promise itself keeps running. */
export function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("tempo esgotado")), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Radii to ask for, in order. The last one is the requested radius. */
export function searchSteps(radius: number): number[] {
  return radius === 5000 ? [...WIDE_STEPS] : [radius];
}

/** With `found` crossings inside `step`, is `next` likely to be enough? (Streets are roughly even.) */
function worthTrying(found: number, step: number, next: number): boolean {
  return found * (next / step) ** 2 >= FINAL_LIMIT;
}

type Source = "cache" | "overpass" | "stale-cache";
export interface CachedAnswer<T = Crossing> {
  crossings: T[];
  source: Source;
}

export async function getCrossingsCached(
  deps: Deps,
  center: LatLng,
  radiusRequested: number,
): Promise<CachedAnswer> {
  const radius = snapRadius(radiusRequested);
  // A stored 1 km answer already holds everything within 500 m.
  const wider = radius < 1000 ? await fromWider(deps, center, radius) : null;
  if (wider?.source === "cache") return wider;
  const steps = searchSteps(radius);
  let found = 0;
  let previous = 0;
  for (const step of steps) {
    // Sparse area: skip the middle step, it would only add a wait before the full radius.
    if (previous && step !== radius && !worthTrying(found, previous, step)) continue;
    const answer = await cachedStep(deps, center, step).catch((e: unknown) => {
      if (wider) return wider; // expired, but better than an error
      throw e;
    });
    // Enough inside a smaller circle: these ARE the nearest ones in the requested radius.
    if (step === radius || answer.crossings.length >= FINAL_LIMIT) return answer;
    found = answer.crossings.length;
    previous = step;
  }
  throw new Error("raio inválido"); // unreachable: the last step is always the requested radius
}

/**
 * True when a list cut at its nearest items still holds everything within `radius` of `center`.
 * `drift` is how far `center` may be from the point the list was made for.
 */
export function coversRadius(list: Crossing[], listRadius: number, drift: number, radius: number): boolean {
  const reach = list.length < FINAL_LIMIT ? listRadius : Math.max(...list.map((c) => c.distanceMeters ?? 0));
  return reach - drift >= radius;
}

async function fromWider(deps: Deps, center: LatLng, radius: number): Promise<CachedAnswer | null> {
  const snapped = snapCenter(center);
  const cached = await deps.store.get(cacheKey(snapped, 1000)).catch(() => null);
  if (!cached || cached.payload.length === 0) return null;
  // The list was made for the cell center (server) or for any point of the cell (device).
  const drift = haversine(snapped, center) + SNAP_MARGIN_M;
  if (!coversRadius(cached.payload, 1000, drift, radius)) return null;
  const fresh = (deps.now ?? Date.now)() - cached.fetchedAt < TTL_MS;
  return { crossings: rebase(cached.payload, center, radius), source: fresh ? "cache" : "stale-cache" };
}

/** What is already stored for this search, at any age, without asking the network. */
export async function peekCrossings(
  store: CacheStore,
  center: LatLng,
  radiusRequested: number,
): Promise<Crossing[] | null> {
  const radius = snapRadius(radiusRequested);
  for (const step of searchSteps(radius)) {
    const cached = await store.get(cacheKey(snapCenter(center), step)).catch(() => null);
    if (!cached || cached.payload.length === 0) continue;
    const crossings = rebase(cached.payload, center, step);
    if (step === radius || crossings.length >= FINAL_LIMIT) return crossings;
  }
  return null;
}

/** One cached query: `radius` is exactly what is asked for and stored. */
export async function cachedStep<T extends LatLng = Crossing>(
  deps: Deps<T>,
  center: LatLng,
  radius: number,
  keyFor: (snapped: LatLng, radius: number) => string = cacheKey,
): Promise<CachedAnswer<T>> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => {});
  const snapped = snapCenter(center);
  const key = keyFor(snapped, radius);

  // The cache must never break a search: any store error is treated as a miss.
  let cached: Awaited<ReturnType<CacheStore<T>["get"]>> = null;
  try {
    cached = await deps.store.get(key);
  } catch (e) {
    log("cache read failed", e);
  }

  if (cached) {
    const ttl = cached.payload.length === 0 ? TTL_EMPTY_MS : TTL_MS;
    if (now() - cached.fetchedAt < ttl) {
      return { crossings: rebase(cached.payload, center, radius, deps.finalLimit), source: "cache" };
    }
  }

  try {
    const request = deps.fetcher(snapped, radius + SNAP_MARGIN_M, CACHE_LIMIT);
    const fresh = cached ? await within(request, deps.staleAfterMs ?? STALE_AFTER_MS) : await request;
    try {
      await deps.store.set(key, fresh);
    } catch (e) {
      log("cache write failed", e);
    }
    return { crossings: rebase(fresh, center, radius, deps.finalLimit), source: "overpass" };
  } catch (e) {
    // Overpass is down but we have an old answer: better than an error.
    if (cached) {
      log("overpass failed, serving stale cache", e);
      return { crossings: rebase(cached.payload, center, radius, deps.finalLimit), source: "stale-cache" };
    }
    throw e;
  }
}
