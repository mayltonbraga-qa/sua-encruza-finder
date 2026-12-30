// Second half of scripts/build-crossings.py: streets of one square (JSON) -> files in public/crossings.
// Uses the app's own detection, so the copy and a live search agree.
// Usage: bun scripts/detect-crossings.ts <streets.json> <output folder> <west> <south> <side, in tiles>
import fs from "node:fs";
import path from "node:path";
import type { Crossing } from "../src/lib/crossings";
import { SCALE, TILES_PER_DEG, TRAFFIC_ORDER, type CrossingFile } from "../src/lib/crossing-tiles";
import { detectCrossings } from "../src/lib/overpass";

const MINOR_FIRST = ["track", "service", "living_street", "unclassified", "residential", "road", "tertiary", "secondary", "primary", "trunk"];

const [input, out, ...numbers] = process.argv.slice(2);
const [west, south, side] = numbers.map(Number);
const middle = { lat: (south + side / 2) / TILES_PER_DEG, lng: (west + side / 2) / TILES_PER_DEG };
const all = detectCrossings(JSON.parse(fs.readFileSync(input, "utf8")), middle, Infinity, Infinity);

const tiles = new Map<string, Crossing[]>();
for (const c of all) {
  const x = Math.floor(c.lng * TILES_PER_DEG);
  const y = Math.floor(c.lat * TILES_PER_DEG);
  if (x < west || x >= west + side || y < south || y >= south + side) continue; // belongs to the next square
  const name = `${x}_${y}`;
  tiles.set(name, [...(tiles.get(name) ?? []), c]);
}

for (const [name, crossings] of tiles) {
  const file: CrossingFile = { n: [], k: [], c: [] };
  const indexIn = (list: string[], value: string) => {
    const i = list.indexOf(value);
    return i >= 0 ? i : list.push(value) - 1;
  };
  const names = new Map<string, number>();
  const nameIndex = (s: string) => {
    let i = names.get(s);
    if (i === undefined) names.set(s, (i = file.n.push(s) - 1));
    return i;
  };
  const [x0, y0] = name.split("_").map((v) => Number(v) / TILES_PER_DEG);
  let previous = 0;
  for (const c of crossings.sort((a, b) => a.id - b.id)) {
    const minor = [...(c.roadClasses ?? [])].sort((a, b) => MINOR_FIRST.indexOf(a) - MINOR_FIRST.indexOf(b))[0];
    let extra = -1;
    if (c.streets.length === 0 && c.nearStreet) extra = nameIndex(c.nearStreet);
    if (c.streets.length === 1 && minor) extra = indexIn(file.k, minor);
    file.c.push([
      c.id - previous,
      Math.round((c.lng - x0) * SCALE),
      Math.round((c.lat - y0) * SCALE),
      c.degree,
      TRAFFIC_ORDER.indexOf(c.traffic ?? "baixa"),
      c.streets.map(nameIndex),
      extra,
    ]);
    previous = c.id;
  }
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(file));
}
console.log(all.length);
