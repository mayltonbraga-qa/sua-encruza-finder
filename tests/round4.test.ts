import { mergeDuplicates, detectCrossings, type OsmElement } from "../src/lib/overpass.ts";
import { type Crossing } from "../src/lib/crossings.ts";
import { makeLatest } from "../src/lib/latest.ts";
import { activeFilterCount, applyFilters, countByType, toggleType } from "../src/lib/filters.ts";
import { headingTo } from "../src/lib/geo.ts";
import { areaKey, getArea, resolveArea } from "../src/lib/area-cache.ts";

function first<T>(list: T[]): T {
  const item = list[0];
  if (item === undefined) throw new Error("Expected a result");
  return item;
}
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---------- QA-04: duplicates (the exact patterns from the retest) ----------
const C = { lat: -22.3681, lng: -46.9439 };
const M = 1 / 111000;
const mk = (id: number, dyM: number, dxM: number, streets: string[], degree: number): Crossing => ({
  id, lat: C.lat + dyM * M, lng: C.lng + (dxM * M) / 0.926, streets, degree,
  type: degree >= 5 ? "multipla" : degree === 4 ? "cruz" : "t", distanceMeters: 0, traffic: "baixa", isolated: true,
});
{
  // "Av. Nove de Abril × Rua Dorival Bueno +1" (3 names) and "…" (2 names), a few meters apart
  const r = mergeDuplicates([mk(10, 234, 0, ["Av. Nove de Abril", "Rua Dorival Bueno", "Rua X"], 3), mk(11, 236, 3, ["Av. Nove de Abril", "Rua Dorival Bueno"], 3)], C);
  check("3-name + 2-name versions of the same crossing -> one", r.length, 1);
  check("merged keeps all names", first(r).streets.length, 3);
}
{
  // T and Cruz of the same two avenues, 64 m apart (wide median)
  const r = mergeDuplicates([mk(20, 247, 0, ["Av. Marechal Castelo Branco", "Av. Nove de Abril"], 3), mk(21, 311, 0, ["Av. Marechal Castelo Branco", "Av. Nove de Abril", "Rua Z"], 4)], C);
  check("T + Cruz of the same avenues 64 m apart -> one, shown as Cruz", [r.length, first(r).type, first(r).degree], [1, "cruz", 4]);
}
check("same two streets but 150 m apart -> two places", mergeDuplicates([mk(30, 100, 0, ["Rua A", "Rua B"], 3), mk(31, 250, 0, ["Rua A", "Rua B"], 3)], C).length, 2);
check("only ONE shared street name -> NOT merged (a long street has many crossings)",
  mergeDuplicates([mk(40, 100, 0, ["Rua Henrique Coppi", "Rua X"], 3), mk(41, 130, 0, ["Rua Henrique Coppi", "Rua Y"], 3)], C).length, 2);
check("two unnamed crossings 15 m apart -> one", mergeDuplicates([mk(50, 334, 0, [], 3), mk(51, 341, 10, [], 3)], C).length, 1);
check("two unnamed crossings 60 m apart -> kept apart", mergeDuplicates([mk(60, 334, 0, [], 3), mk(61, 394, 0, [], 3)], C).length, 2);
{
  const r = mergeDuplicates([mk(70, 300, 0, ["Rua A", "Rua B"], 3), mk(71, 340, 0, ["Rua A", "Rua B"], 3)], C);
  check("merged crossing: distance recomputed from the user, not stale", Math.round(first(r).distanceMeters ?? 0) > 300 && Math.round(first(r).distanceMeters ?? 0) < 340, true);
}
{
  // performance guard: thousands of crossings must not be quadratic
  const many: Crossing[] = [];
  for (let i = 0; i < 6000; i++) many.push(mk(1000 + i, (i % 80) * 60, Math.floor(i / 80) * 60, [`Rua ${i % 80}`, `Rua ${Math.floor(i / 80)}`], 4));
  const t0 = Date.now();
  const out = mergeDuplicates(many, C);
  check("6000 crossings merge in well under a second", [Date.now() - t0 < 1000, out.length > 5000], [true, true]);
}

// ---------- N7: unnamed crossings get a useful label ----------
const O = { lat: -22.36, lng: -46.94 };
const pt = (dy: number, dx: number) => ({ lat: O.lat + dy / 111000, lon: O.lng + dx / 102800 });
const way = (id: number, pts: [number, number, number][], tags: Record<string, string>): OsmElement => ({ type: "way", id, nodes: pts.map((p) => p[2]), geometry: pts.map(([a, b]) => pt(a, b)), tags });
{
  const els: OsmElement[] = [
    way(1, [[-30, 0, 10], [0, 0, 1], [30, 0, 11]], { highway: "track" }),          // unnamed
    way(2, [[0, -30, 12], [0, 0, 1], [0, 30, 13]], { highway: "track" }),          // unnamed
    way(3, [[60, -80, 20], [60, 80, 21]], { highway: "residential", name: "Rua das Flores" }), // named street ~60 m north
  ];
  const r = first(detectCrossings(els, O, 500));
  check("unnamed crossing remembers the nearest named street", [r.streets.length, r.nearStreet], [0, "Rua das Flores"]);
  const far = first(detectCrossings(els.slice(0, 2).concat(way(3, [[400, -80, 20], [400, 80, 21]], { highway: "residential", name: "Rua Longe" })), O, 500));
  check("a street 400 m away is NOT used as a label", far.nearStreet, undefined);
}

// ---------- N2: latest request wins ----------
{
  const latest = makeLatest();
  const applied: string[] = [];
  const run = (label: string, ms: number) => {
    const id = latest.next();
    return new Promise<void>((res) => setTimeout(() => { if (latest.isCurrent(id)) applied.push(label); res(); }, ms));
  };
  // old search (slow, 40 ms) started first; new search (fast, 5 ms) started after: the old answer arrives LAST
  await Promise.all([run("old position", 40), run("searched address", 5)]);
  check("a slow old search can no longer overwrite the new one", applied, ["searched address"]);
  const l2 = makeLatest(); const a = l2.next(); const b = l2.next();
  check("isCurrent only for the newest", [l2.isCurrent(a), l2.isCurrent(b)], [false, true]);
}

// ---------- N1: filters ----------
{
  const L = [mk(1, 1, 0, ["a"], 4), mk(2, 2, 0, ["b"], 3), mk(3, 3, 0, ["c"], 3), mk(4, 4, 0, ["d"], 5)];
  const second = L[1];
  if (!second) throw new Error("Missing fixture");
  second.isolated = false;
  const none = { types: new Set<never>(), onlyIsolated: false };
  check("nothing selected -> everything shows", applyFilters(L, none).length, 4);
  check("select Cruz -> ONLY crosses", applyFilters(L, { types: new Set(["cruz" as const]), onlyIsolated: false }).map((c) => c.id), [1]);
  check("select T -> only Ts", applyFilters(L, { types: new Set(["t" as const]), onlyIsolated: false }).map((c) => c.id), [2, 3]);
  check("select two types -> both", applyFilters(L, { types: new Set(["cruz" as const, "multipla" as const]), onlyIsolated: false }).map((c) => c.id), [1, 4]);
  check("quiet-only combines with type", applyFilters(L, { types: new Set(["t" as const]), onlyIsolated: true }).map((c) => c.id), [3]);
  check("chip numbers add up to the total", Object.values(countByType(L, false)).reduce((a, b) => a + b, 0), 4);
  check("chip numbers follow the quiet-only switch", countByType(L, true), { cruz: 1, t: 1, multipla: 1 });
  const s1 = toggleType(new Set(), "cruz"); const s2 = toggleType(s1, "cruz");
  check("tap selects, tap again clears (back to everything)", [[...s1], [...s2]], [["cruz"], []]);
  check("filters badge", [activeFilterCount(none, 1000, 1000), activeFilterCount({ types: new Set(["t" as const]), onlyIsolated: true }, 500, 1000)], [0, 3]);
}

// ---------- QA-01: Street View looks AT the crossing ----------
{
  const from = { lat: -22.36817, lng: -46.94396 };
  check("heading: crossing to the north -> 0", headingTo(from, { lat: -22.3670, lng: -46.94396 }), 0);
  check("heading: east -> ~90", Math.abs(headingTo(from, { lat: -22.36817, lng: -46.9430 }) - 90) <= 1, true);
  check("heading: south -> 180, west -> ~270", [headingTo(from, { lat: -22.3695, lng: -46.94396 }), Math.abs(headingTo(from, { lat: -22.36817, lng: -46.9450 }) - 270) <= 1], [180, true]);
}

// ---------- N6/QA-08: e-mail wraps at natural points ----------

// ---------- N4: neighbourhood is resolved once, then remembered ----------
{
  const no = () => Promise.resolve();
  let calls = 0;
  const flaky = async () => (++calls < 2 ? null : "Lot. Morro do Ouro, Mogi Guaçu - SP");
  const a = await resolveArea(-22.36817, -46.94396, flaky, { sleep: no });
  check("empty answer is retried and then resolves", [a, calls], ["Lot. Morro do Ouro, Mogi Guaçu - SP", 2]);
  check("remembered: asking again does not call the geocoder", [await resolveArea(-22.36817, -46.94396, async () => { calls++; return null; }, { sleep: no }), calls], ["Lot. Morro do Ouro, Mogi Guaçu - SP", 2]);
  check("same point = same key, other point = other key", [areaKey(-22.368171, -46.943961) === areaKey(-22.368171, -46.943961), areaKey(-22.36817, -46.94396) === areaKey(-22.36917, -46.94396)], [true, false]);
  const never = await resolveArea(1, 1, async () => null, { sleep: no });
  check("still nothing after the retry -> null (screen shows a retry, not a wrong value)", [never, getArea(1, 1)], [null, null]);
  const thrower = await resolveArea(2, 2, async () => { throw new Error("net"); }, { sleep: no });
  check("a failing geocoder never throws", thrower, null);
  let n = 0;
  const cancelled = await resolveArea(3, 3, async () => { n++; return null; }, { sleep: no, isCancelled: () => true });
  check("cancelled (user opened another place): stops without calling", [cancelled, n], [null, 0]);
}

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
