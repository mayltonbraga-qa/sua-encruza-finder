import type { OsmElement } from "../src/lib/overpass.ts";
import { snapCenter, TTL_MS, type CacheStore } from "../src/lib/crossings-cache.ts";
import { haversine } from "../src/lib/crossings.ts";
import { favoriteCrossing, favoritePlace } from "../src/lib/favorite-crossing.ts";
import { PLACE_ICONS, pinUrl } from "../src/lib/place-icons.ts";
import {
  buildPlacesQuery, cemeteryCare, countKinds, formatHours, getPlacesCached, isPlace, kindOf, PLACE_INFO, PLACE_KINDS, placeId, placesKey, placeName, placeTitle, readPlaces, snapPlaceRadius, type PowerPlace,
} from "../src/lib/places.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const C = { lat: -22.966, lng: -43.223 };
/** A point `east`/`north` meters from C. */
const at = (east: number, north: number) => ({ lat: C.lat + north / 110540, lon: C.lng + east / (111320 * Math.cos((C.lat * Math.PI) / 180)) });
const node = (id: number, p: { lat: number; lon: number }, tags: Record<string, string>): OsmElement => ({ type: "node", id, ...p, tags });
const way = (id: number, pts: Array<{ lat: number; lon: number } | null>, tags: Record<string, string>): OsmElement => ({ type: "way", id, geometry: pts, tags });
const near = (got: number | undefined, want: number, tol = 5) => got != null && Math.abs(got - want) <= tol;
const dist = (p: PowerPlace) => haversine(C, p);

// --- kinds
check("each tag becomes its kind", [
  { waterway: "waterfall" }, { natural: "beach" }, { natural: "spring" }, { natural: "wood" }, { landuse: "forest" }, { natural: "water" },
  { waterway: "river" }, { natural: "wetland", wetland: "mangrove" }, { landuse: "cemetery" }, { amenity: "grave_yard" }, { highway: "residential" },
].map((t) => kindOf(t as Record<string, string>)), ["cachoeira", "praia", "mina", "mata", "mata", "lago", "rio", "mangue", "cemiterio", "cemiterio", null]);
check("pet cemeteries are left out", [kindOf({ landuse: "cemetery", cemetery: "pet" }), kindOf({ landuse: "cemetery", name: "Cemitério Animal Vertical" })], [null, null]);

// --- query
const q = buildPlacesQuery(C, 5220);
check("query: radius, clipped geometry and balanced brackets", [
  q.includes("around:5220,-22.966,-43.223"), /out geom\(-23\.0\d+,-43\.2\d+,-22\.9\d+,-43\.1\d+\) qt;/.test(q),
  q.split("(").length === q.split(")").length, q.split("[").length === q.split("]").length,
], [true, true, true, true]);
check("private places are never asked for", q.split("\n").filter((l) => l.startsWith("nwr")).every((l) => l.includes('["access"!~"^(private|no)$"]')), true);

// --- reading
{
  const r = readPlaces([
    way(1, [at(-3000, 800), at(3000, 800)], { waterway: "river", name: "Rio Rainha" }),
    way(2, [at(3000, 800), at(4000, 2000)], { waterway: "river", name: "Rio Rainha" }),
    way(3, [at(900, 900), at(1100, 900), at(1100, 1100), at(900, 1100), at(900, 900)], { landuse: "cemetery", name: "Cemitério São João", opening_hours: "Mo-Su 07:00-17:00" }),
    node(4, at(0, 2000), { natural: "spring" }),
    node(5, at(0, 9000), { waterway: "waterfall", name: "Longe" }),
    way(6, [null, at(1000, 0), at(2000, 0), null], { natural: "beach", name: "Praia" }),
    { type: "relation", id: 7, tags: { natural: "wood", name: "Floresta" }, members: [{ type: "way", geometry: [at(-500, -500), at(-500, 500)] }] },
    way(8, [], { natural: "wood", name: "Sem geometria" }),
  ], C, 5000);
  const by = (k: string) => r.find((p) => p.kind === k)!;
  check("nearest first; far, empty and repeated river pieces left out", r.map((p) => p.kind), ["mata", "rio", "praia", "cemiterio", "mina"]);
  check("a river is as near as its nearest bank, between two drawn points", near(dist(by("rio")), 800), true);
  check("a cemetery uses its middle", near(dist(by("cemiterio")), Math.hypot(1000, 1000), 8), true);
  check("clipped geometry (nulls) is read", near(dist(by("praia")), 1000), true);
  check("relation members are read", near(dist(by("mata")), 500), true);
  check("opening hours kept", by("cemiterio").hours, "Mo-Su 07:00-17:00");
  check("a place without a name is told apart by its distance", [placeTitle({ kind: "mina", distanceMeters: 606 }), placeTitle({ kind: "mina" }), placeName({ kind: "mina" })], ["Mina de água · 606 m", "Mina de água", "Mina de água"]);
  check("a named place keeps its name", placeTitle({ kind: "praia", name: "Praia X", distanceMeters: 10 }), "Praia X");
  check("counts per kind", [countKinds(r).rio, countKinds(r).mangue], [1, 0]);
}
{
  const patches = Array.from({ length: 5 }, (_, i) => node(20 + i, at(100 + i * 300, 0), { wetland: "mangrove" }));
  const names = [node(30, at(0, 100), { landuse: "cemetery", name: "Cemitério Municipal" }), node(31, at(0, 4000), { landuse: "cemetery", name: "Cemiterio municipal" })];
  const r = readPlaces([...patches, ...names], C, 5000);
  check("mangrove patches side by side become fewer places", r.filter((p) => p.kind === "mangue").length, 2);
  check("same name in different districts stays two cemeteries", r.filter((p) => p.kind === "cemiterio").length, 2);
  const many = Array.from({ length: 90 }, (_, i) => node(100 + i, at(0, 100 + i * 50), { natural: "spring" }));
  const m = readPlaces([...many, node(999, at(0, 4900), { waterway: "waterfall" })], C, 5000);
  check("many places of one kind do not hide the others", [m.filter((p) => p.kind === "mina").length, m.at(-1)?.kind], [60, "cachoeira"]);
}
check("node, way and relation with the same number stay apart", new Set([placeId("node", 5), placeId("way", 5), placeId("relation", 5)]).size, 3);
check("ids stay exact integers", Number.isSafeInteger(placeId("relation", 99_999_999_999)), true);

// --- texts and icons
check("a spring is linked to Oxum", PLACE_INFO.mina.orixa, "Oxum");
check("every kind has an icon and texts", PLACE_KINDS.every((k) => PLACE_ICONS[k].startsWith("<") && PLACE_INFO[k].care.length > 0 === (k !== "cemiterio")), true);
check("opening hours in Portuguese, or nothing when not simple", ["Mo-Su 07:00-17:00", "Mo-Fr 08:00-18:00; Sa,Su 08:00-12:00", "24/7", "sunrise-sunset", "Mo-Fr 08:00-12:00,14:00-18:00", undefined].map(formatHours),
  ["seg a dom, 07:00 às 17:00", "seg a sex, 08:00 às 18:00; sáb, dom, 08:00 às 12:00", "todos os dias, 24 horas", null, null, null]);
check("cemetery text is its own: hours, permission, respect, and nothing about nature or water", [
  cemeteryCare("Mo-Su 07:00-17:00")[0].includes("07:00 às 17:00"), cemeteryCare()[0].includes("horário de visita"), cemeteryCare().some((t) => t.includes("permitidas")),
  cemeteryCare().some((t) => /água|margem|decompõe|árvore/.test(t)),
], [true, true, true, false]);
check("pins are valid image addresses", PLACE_KINDS.every((k) => decodeURIComponent(pinUrl(k, "#123456").split(",").slice(1).join(",")).endsWith("</svg>")), true);

// --- favorites
{
  const row = { osm_node_id: 1e14 + 7, crossing_type: "praia", latitude: 1, longitude: 2, name: "Praia X" };
  const p = favoritePlace(row);
  check("a saved place opens as a place", [p && isPlace(p), p?.kind, p?.name, p?.id], [true, "praia", "Praia X", 1e14 + 7]);
  check("a saved crossing is still a crossing", [favoritePlace({ ...row, crossing_type: "t" }), favoriteCrossing({ ...row, crossing_type: "t" }).type], [null, "t"]);
}

// --- cache
(async () => {
  check("radius goes up to the next option", [1, 5000, 7000, 99999].map(snapPlaceRadius), [5000, 5000, 10000, 20000]);
  const rows = new Map<string, { payload: PowerPlace[]; fetchedAt: number }>();
  let clock = 1e12;
  const store: CacheStore<PowerPlace> = { get: async (k) => rows.get(k) ?? null, set: async (k, payload) => { rows.set(k, { payload, fetchedAt: clock }); } };
  let calls = 0;
  let down = false;
  const many = Array.from({ length: 250 }, (_, i): PowerPlace => ({ id: i + 1, lat: C.lat, lng: C.lng + i * 0.0001, kind: "mina" }));
  const deps = { store, now: () => clock, fetcher: async () => { calls++; if (down) throw new Error("fora"); return many; } };
  const a = await getPlacesCached(deps, C, 5000);
  const b = await getPlacesCached(deps, C, 5000);
  check("second search comes from the cache, and is not cut at 200", [a.source, b.source, calls, b.crossings.length], ["overpass", "cache", 1, 250]);
  check("own cache key", [...rows.keys()], [placesKey(snapCenter(C), 5000)]);
  check("distances come from the person, not from the cell", b.crossings[0].distanceMeters, 0);
  clock += TTL_MS + 1;
  down = true;
  check("source down: old answer, labelled", (await getPlacesCached(deps, C, 5000)).source, "stale-cache");

  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
