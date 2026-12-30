import { classifyDegree, type Crossing, type Traffic } from "./crossings";
import { FINAL_LIMIT, rebase, searchSteps, snapRadius } from "./crossings-cache";
import coverage from "./crossing-coverage.json";

// Our own copy of the crossings, for the regions with most streets: public/crossings/{x}_{y}.json,
// written by scripts/build-crossings.py. Keep both sides in step. Other regions still ask the server.

/** Side of the square covered by each file: 1 / TILES_PER_DEG degree (~11 km). */
export const TILES_PER_DEG = 10;
/** Coordinates are stored in 1 / SCALE degree (~1 m), from the south-west corner of the square. */
export const SCALE = 100000;
const KEEP = 12;
export const TRAFFIC_ORDER: Traffic[] = ["baixa", "media", "alta"];

type LatLng = { lat: number; lng: number };
/**
 * [id minus the previous id, x, y, roads, index in TRAFFIC_ORDER, indexes of the street names, extra].
 * extra: with no name, the index of the nearest street; with one name, the index of the road class
 * of the leg without a name; -1 when there is none.
 */
export type CrossingRow = [number, number, number, number, number, number[], number];
export interface CrossingFile {
  /** Street names. */
  n: string[];
  /** Road classes. */
  k: string[];
  c: CrossingRow[];
}

/** Files that can hold something within the radius. */
export function crossingTilesFor(center: LatLng, radiusMeters: number): string[] {
  const dLat = radiusMeters / 110540;
  const dLng = radiusMeters / (111320 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2));
  const cell = (v: number) => Math.floor(v * TILES_PER_DEG);
  const out: string[] = [];
  for (let x = cell(center.lng - dLng); x <= cell(center.lng + dLng); x++) {
    for (let y = cell(center.lat - dLat); y <= cell(center.lat + dLat); y++) out.push(`${x}_${y}`);
  }
  return out;
}

export function readCrossingTile(name: string, file: CrossingFile): Crossing[] {
  const [x0, y0] = name.split("_").map((v) => Number(v) / TILES_PER_DEG);
  let id = 0;
  return file.c.map(([step, x, y, degree, trafficIndex, names, extra]): Crossing => {
    id += step;
    const traffic = TRAFFIC_ORDER[trafficIndex] ?? "baixa";
    return {
      id,
      lat: y0 + y / SCALE,
      lng: x0 + x / SCALE,
      degree,
      type: classifyDegree(degree),
      streets: names.map((i) => file.n[i]),
      traffic,
      isolated: traffic === "baixa",
      ...(extra >= 0 && names.length === 0 && { nearStreet: file.n[extra] }),
      ...(extra >= 0 && names.length === 1 && { roadClasses: [file.k[extra]] }),
    };
  });
}

/** Squares with a file, and squares known to have no crossing at all (open sea next to a city). */
const withFile = new Set<string>(coverage.files);
const empty = new Set<string>(coverage.empty);
const loaded = new Map<string, Promise<Crossing[]>>();

function loadTile(name: string): Promise<Crossing[]> {
  if (empty.has(name)) return Promise.resolve([]);
  const known = loaded.get(name);
  if (known) return known;
  const request = (async () => {
    const res = await fetch(`/crossings/${name}.json`);
    // The site answers an address that does not exist with its own page.
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error(`HTTP ${res.status}`);
    return readCrossingTile(name, (await res.json()) as CrossingFile);
  })();
  loaded.set(name, request);
  request.catch(() => loaded.delete(name)); // try again next time
  const oldest = loaded.keys().next().value;
  if (loaded.size > KEEP && oldest !== undefined) loaded.delete(oldest);
  return request;
}

/** The nearest crossings from our own copy, or null when it does not cover the whole search. */
export async function crossingsFromCopy(
  center: LatLng,
  radiusRequested: number,
  load: (name: string) => Promise<Crossing[]> = loadTile,
  covers: (name: string) => boolean = (name) => withFile.has(name) || empty.has(name),
): Promise<Crossing[] | null> {
  const radius = snapRadius(radiusRequested);
  for (const step of searchSteps(radius)) {
    const names = crossingTilesFor(center, step);
    if (!names.every(covers)) return null;
    const found = rebase((await Promise.all(names.map(load))).flat(), center, step);
    // Enough inside a smaller circle: these ARE the nearest ones in the requested radius.
    if (step === radius || found.length >= FINAL_LIMIT) return found;
  }
  return null;
}
