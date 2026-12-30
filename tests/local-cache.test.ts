import { createLocalCrossingStore, LOCAL_CACHE_MAX_ENTRIES, LOCAL_CACHE_PREFIX, type KeyValueStore } from "../src/lib/crossings-local-cache.ts";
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

/** In-memory stand-in for window.localStorage. */
function fakeStorage(): KeyValueStore & { keys(): string[] } {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    keys: () => [...m.keys()],
  };
}

let clock = 1_000_000;
const now = () => clock;

(async () => {
  // store round-trip
  {
    const storage = fakeStorage();
    const store = createLocalCrossingStore(storage, now);
    check("empty store reads null", await store.get("v5:1:2:1000"), null);
    await store.set("v5:1:2:1000", [mkC(1, 0.001)]);
    const back = await store.get("v5:1:2:1000");
    check("stored crossings come back", [back?.payload.length, back?.fetchedAt], [1, clock]);
  }
  // corrupted entry does not break reads
  {
    const storage = fakeStorage();
    storage.setItem(`${LOCAL_CACHE_PREFIX}v5:1:2:1000`, "{not json");
    const store = createLocalCrossingStore(storage, now);
    check("corrupted entry reads null", await store.get("v5:1:2:1000"), null);
  }
  // prune keeps only the newest entries
  {
    const storage = fakeStorage();
    const store = createLocalCrossingStore(storage, now);
    for (let i = 0; i < LOCAL_CACHE_MAX_ENTRIES + 3; i++) {
      clock += 1000;
      await store.set(`v5:${i}:2:1000`, [mkC(i, 0.001)]);
    }
    check("prune keeps at most MAX entries", storage.keys().length, LOCAL_CACHE_MAX_ENTRIES);
    check("prune drops the oldest", await store.get("v5:0:2:1000"), null);
    check("prune keeps the newest", (await store.get(`v5:${LOCAL_CACHE_MAX_ENTRIES + 2}:2:1000`))?.payload.length, 1);
  }
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
