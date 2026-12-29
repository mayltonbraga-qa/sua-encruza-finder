import fs from "node:fs";
import path from "node:path";
import { haversine } from "../src/lib/crossings.ts";
import { favoriteCrossing, favoritePlace } from "../src/lib/favorite-crossing.ts";
import { PLACE_ICONS, pinUrl } from "../src/lib/place-icons.ts";
import {
  cemeteryCare, countKinds, formatHours, isPlace, nearestPlaces, PLACE_INFO, PLACE_KINDS, placeName, placeTitle, type PlaceKind, type PowerPlace, type StoredPlace,
} from "../src/lib/places.ts";
import { loadPlaces, readTile, tilesFor, type TileFile } from "../src/lib/place-tiles.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const C = { lat: -22.966, lng: -43.223 };
/** A point `east`/`north` meters from C. */
const at = (east: number, north: number) => ({ lat: C.lat + north / 110540, lng: C.lng + east / (111320 * Math.cos((C.lat * Math.PI) / 180)) });
const place = (id: number, kind: PlaceKind, name: string | null, ...lines: Array<Array<{ lat: number; lng: number }>>): StoredPlace => ({ id, kind, ...(name && { name }), lines });
const near = (got: number | undefined, want: number, tol = 5) => got != null && Math.abs(got - want) <= tol;
const dist = (p: PowerPlace) => haversine(C, p);

// --- reading
{
  const r = nearestPlaces([
    place(1, "rio", "Rio Rainha", [at(-3000, 800), at(3000, 800)]),
    place(2, "rio", "Rio Rainha", [at(3000, 800), at(4000, 2000)]),
    { ...place(3, "cemiterio", "Cemitério São João", [at(1000, 1000)]), hours: "Mo-Su 07:00-17:00" },
    place(4, "mina", null, [at(0, 2000)]),
    place(5, "cachoeira", "Longe", [at(0, 9000)]),
    place(7, "mata", "Floresta", [at(-500, -500), at(-500, 500)], [at(-900, 0)]),
    place(8, "mata", "Sem geometria"),
  ], C, 5000);
  const by = (k: string) => r.find((p) => p.kind === k)!;
  check("nearest first; far, empty and repeated river pieces left out", r.map((p) => p.kind), ["mata", "rio", "cemiterio", "mina"]);
  check("a river is as near as its nearest bank, between two drawn points", near(dist(by("rio")), 800), true);
  check("a place with several lines uses the nearest one", near(dist(by("mata")), 500), true);
  check("opening hours kept, lines dropped", [by("cemiterio").hours, "lines" in by("cemiterio")], ["Mo-Su 07:00-17:00", false]);
  check("a place without a name is told apart by its distance", [placeTitle({ kind: "mina", distanceMeters: 606 }), placeTitle({ kind: "mina" }), placeName({ kind: "mina" })], ["Mina de água · 606 m", "Mina de água", "Mina de água"]);
  check("a named place keeps its name", placeTitle({ kind: "praia", name: "Praia X", distanceMeters: 10 }), "Praia X");
  check("counts per kind", [countKinds(r).rio, countKinds(r).mangue], [1, 0]);
}
{
  const patches = Array.from({ length: 5 }, (_, i) => place(20 + i, "mangue", null, [at(100 + i * 300, 0)]));
  const r = nearestPlaces([...patches, place(30, "cemiterio", "Cemitério Municipal", [at(0, 100)]), place(31, "cemiterio", "Cemiterio municipal", [at(0, 4000)])], C, 5000);
  check("mangrove patches side by side become fewer places", r.filter((p) => p.kind === "mangue").length, 2);
  check("same name in different districts stays two cemeteries", r.filter((p) => p.kind === "cemiterio").length, 2);
  check("one place cut by the edge of a file appears once", nearestPlaces([place(9, "mangue", null, [at(0, 100)]), place(9, "mangue", null, [at(0, 4000)])], C, 5000).length, 1);
  const many = Array.from({ length: 90 }, (_, i) => place(100 + i, "mina", null, [at(0, 100 + i * 50)]));
  const m = nearestPlaces([...many, place(999, "cachoeira", null, [at(0, 4900)])], C, 5000);
  check("many places of one kind do not hide the others", [m.filter((p) => p.kind === "mina").length, m.at(-1)?.kind], [60, "cachoeira"]);
}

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

// --- files
check("files needed: one inside a square, four near a corner", [tilesFor({ lat: -22.5, lng: -43.5 }, 5000), tilesFor({ lat: -22.99, lng: -43.99 }, 5000).sort()],
  [["-44_-23"], ["-44_-23", "-44_-24", "-45_-23", "-45_-24"]]);
{
  const [p] = readTile("-44_-23", { v: "x", p: [[7, 5, "Rio X", 0, [[5000, 5000, 100, -100]]]] });
  check("a stored line is read back", [p.kind, p.name, p.lines[0].map((q) => [q.lat.toFixed(4), q.lng.toFixed(4)])], ["rio", "Rio X", [["-22.5000", "-43.5000"], ["-22.5100", "-43.4900"]]]);
  check("a kind added later does not break an older app", readTile("0_0", { v: "x", p: [[1, 99, 0, 0, [[1, 1]]]] }), []);
}

// the real data shipped with the app
const dir = path.resolve(import.meta.dirname, "../public/places");
const files = fs.readdirSync(dir);
let rows = 0;
let bad = 0;
const ids = new Set<number>();
for (const f of files) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as TileFile;
  for (const [id, kind, , , lines] of data.p) {
    rows++;
    ids.add(id);
    if (!Number.isSafeInteger(id) || !PLACE_KINDS[kind] || lines.length === 0 || lines.some((l) => l.length < 2 || l.length % 2 || l.some((n) => !Number.isInteger(n)))) bad++;
  }
}
check("shipped data: enough places, none malformed", [files.length > 500, ids.size > 100_000, rows > 100_000, bad], [true, true, true, 0]);

(async () => {
  let status = 0;
  globalThis.fetch = (async (url: string) => {
    if (status) return new Response("x", { status });
    const f = path.join(dir, path.basename(url));
    return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
  }) as typeof fetch;
  const rio = await loadPlaces(C, 5000);
  const names = rio.map((p) => p.name);
  check("Rio: known places are found", ["Lagoa Rodrigo de Freitas", "Cachoeira dos Primatas", "Praia de Ipanema", "Cemitério de São João Batista"].filter((n) => !names.includes(n)), []);
  check("...and are where they should be", near(rio.find((p) => p.name === "Cachoeira dos Primatas")?.distanceMeters, 991, 30), true);
  check("open sea is empty, not an error", await loadPlaces({ lat: -30.5, lng: -20.5 }, 5000), []);
  status = 503;
  const far = { lat: -3.1, lng: -60.0 };
  check("a failure is an error, never an empty list", await loadPlaces(far, 5000).then(() => "ok", () => "erro"), "erro");
  status = 0;
  check("...and the next try works", (await loadPlaces(far, 5000)).length > 0, true);

  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
