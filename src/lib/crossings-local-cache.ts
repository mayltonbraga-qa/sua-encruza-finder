import { cacheKey, getCrossingsCached, peekCrossings, snapCenter, type CacheStore } from "./crossings-cache";
import { fetchCrossings } from "./overpass";
import type { Crossing } from "./crossings";

// Browser-side copy of the server cache: when Overpass is down, areas the
// user already searched still show their last-known crossings instead of an
// error. Same keys and TTLs as the server cache (v5), so a detection or
// naming change invalidates both. Only public OSM data is stored, keyed by
// snapped grid cell — never the user's exact position.

/** Minimal storage surface, so tests can pass a fake instead of localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export const LOCAL_CACHE_PREFIX = "se.crossings.";
export const LOCAL_CACHE_MAX_ENTRIES = 10;

export function createLocalCrossingStore(
  storage: KeyValueStore,
  now: () => number = Date.now,
): CacheStore {
  const read = (key: string): { payload: Crossing[]; fetchedAt: number } | null => {
    try {
      const raw = storage.getItem(LOCAL_CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { payload: Crossing[]; fetchedAt: number };
      if (!Array.isArray(parsed.payload) || !Number.isFinite(parsed.fetchedAt)) return null;
      return parsed;
    } catch {
      return null;
    }
  };
  return {
    async get(key) {
      return read(key);
    },
    async set(key, payload) {
      try {
        storage.setItem(
          LOCAL_CACHE_PREFIX + key,
          JSON.stringify({ payload, fetchedAt: now() }),
        );
        // Prune the oldest entries so the cache never grows without bound.
        const entries: Array<{ key: string; fetchedAt: number }> = [];
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (!k?.startsWith(LOCAL_CACHE_PREFIX)) continue;
          const e = read(k.slice(LOCAL_CACHE_PREFIX.length));
          if (e) entries.push({ key: k, fetchedAt: e.fetchedAt });
        }
        entries.sort((a, b) => b.fetchedAt - a.fetchedAt);
        for (const extra of entries.slice(LOCAL_CACHE_MAX_ENTRIES)) {
          storage.removeItem(extra.key);
        }
      } catch {
        // A full or unavailable storage must never break a search.
      }
    },
  };
}

/**
 * Direct Overpass search with a local fallback to the last-known crossings.
 * `source` tells the caller whether the answer is fresh ("overpass"), a fresh
 * local copy ("cache"), or an expired local copy served because Overpass is
 * down ("stale-cache") — the UI should say so in the last case.
 */
export async function fetchCrossingsLocal(
  center: { lat: number; lng: number },
  radius: number,
  storage: KeyValueStore,
  fetcher: (center: { lat: number; lng: number }, radius: number, limit: number) => Promise<Crossing[]> = fetchCrossings,
  now: () => number = Date.now,
): Promise<{ crossings: Crossing[]; source: "cache" | "overpass" | "stale-cache" }> {
  return getCrossingsCached(
    { store: createLocalCrossingStore(storage, now), fetcher, now },
    center,
    radius,
  );
}

// The two helpers below run on every search: a blocked storage must read as "nothing saved".

/** Last-known crossings for this search, at any age, to show while the server answers. */
export async function peekCrossingsLocal(
  center: { lat: number; lng: number },
  radius: number,
): Promise<Crossing[] | null> {
  try {
    return await peekCrossings(createLocalCrossingStore(window.localStorage), center, radius);
  } catch {
    return null;
  }
}

export async function saveCrossingsLocal(
  center: { lat: number; lng: number },
  radius: number,
  crossings: Crossing[],
): Promise<void> {
  try {
    await createLocalCrossingStore(window.localStorage).set(cacheKey(snapCenter(center), radius), crossings);
  } catch { /* nothing saved: the next search asks the server again */ }
}
