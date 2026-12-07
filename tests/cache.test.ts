import { cacheKey, getCrossingsCached, rebase, snapCenter, snapRadius, TTL_MS, type CacheStore } from "../src/lib/crossings-cache.ts";
import type { Crossing } from "../src/lib/crossings.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const here = { lat: -22.3612, lng: -46.9421 };
const mkC = (id: number, dLat: number): Crossing => ({
  id, lat: here.lat + dLat, lng: here.lng, type: "cruz", degree: 4, streets: [], distanceMeters: 0,
});
function fakeStore() {
  const m = new Map<string, { payload: Crossing[]; fetchedAt: number }>();
  const calls = { get: 0, set: 0 };
  const store: CacheStore = {
    async get(k) { calls.get++; return m.get(k) ?? null; },
    async set(k, p) { calls.set++; m.set(k, { payload: p, fetchedAt: clock }); },
  };
  return { m, calls, store };
}
let clock = 1_000_000;
const now = () => clock;

// snapping
check("nearby points share a key", cacheKey(snapCenter(here), 1000) === cacheKey(snapCenter({ lat: here.lat + 0.0003, lng: here.lng - 0.0004 }), 1000), true);
check("far points do not", cacheKey(snapCenter(here), 1000) === cacheKey(snapCenter({ lat: here.lat + 0.02, lng: here.lng }), 1000), false);
check("radius snaps to allowed", [snapRadius(300), snapRadius(900), snapRadius(3200), snapRadius(99999)], [500, 1000, 5000, 5000]);

// rebase
const r = rebase([mkC(1, 0.0100), mkC(2, 0.0010), mkC(3, 0.0060)], here, 500);
check("rebase filters by real radius and sorts", r.map((c) => c.id), [2]);
check("rebase recomputes distance", Math.round(r[0].distanceMeters!) > 100 && Math.round(r[0].distanceMeters!) < 120, true);

(async () => {
  // miss -> fetch -> store, then hit without fetching
  {
    const { calls, store } = fakeStore();
    let fetches = 0, usedRadius = 0;
    const fetcher = async (_c: any, rad: number) => { fetches++; usedRadius = rad; return [mkC(2, 0.001)]; };
    const a = await getCrossingsCached({ store, fetcher, now }, here, 1000);
    const b = await getCrossingsCached({ store, fetcher, now }, { lat: here.lat + 0.0004, lng: here.lng }, 1000);
    check("miss fetches once, second call is cache", [a.source, b.source, fetches, calls.set], ["overpass", "cache", 1, 1]);
    check("fetch radius includes snap margin", usedRadius, 1220);
  }
  // expired -> refetch
  {
    const { store } = fakeStore();
    let fetches = 0;
    const fetcher = async () => { fetches++; return [mkC(2, 0.001)]; };
    await getCrossingsCached({ store, fetcher, now }, here, 1000);
    clock += TTL_MS + 1;
    const x = await getCrossingsCached({ store, fetcher, now }, here, 1000);
    check("expired entry is refetched", [x.source, fetches], ["overpass", 2]);
  }
  // overpass down + stale -> serve stale; no cache -> throw
  {
    const { store } = fakeStore();
    await getCrossingsCached({ store, fetcher: async () => [mkC(2, 0.001)], now }, here, 1000);
    clock += TTL_MS + 1;
    const down = async () => { throw new Error("Overpass 504"); };
    const s = await getCrossingsCached({ store, fetcher: down, now }, here, 1000);
    check("stale cache served when Overpass is down", [s.source, s.crossings.length], ["stale-cache", 1]);
    let threw = false;
    try { await getCrossingsCached({ store: fakeStore().store, fetcher: down, now }, here, 1000); } catch { threw = true; }
    check("no cache + Overpass down -> error", threw, true);
  }
  // broken database must not break search
  {
    const broken: CacheStore = { async get() { throw new Error("db down"); }, async set() { throw new Error("db down"); } };
    const x = await getCrossingsCached({ store: broken, fetcher: async () => [mkC(2, 0.001)], now }, here, 1000);
    check("db failure falls back to Overpass", [x.source, x.crossings.length], ["overpass", 1]);
  }
  // empty result is retried after 1 day, not 30
  {
    const { store } = fakeStore();
    let fetches = 0;
    const fetcher = async () => { fetches++; return [] as Crossing[]; };
    await getCrossingsCached({ store, fetcher, now }, here, 1000);
    clock += 25 * 60 * 60 * 1000;
    await getCrossingsCached({ store, fetcher, now }, here, 1000);
    check("empty answers expire after 1 day", fetches, 2);
  }
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
