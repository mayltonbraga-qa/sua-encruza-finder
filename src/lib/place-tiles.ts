import { nearestPlaces, PLACE_KINDS, type PowerPlace, type StoredPlace } from "./places";

// Reads public/places/{x}_{y}.json, written by scripts/build-places.py. Keep both sides in step.

/** Side of the square covered by each file, in degrees (~110 km). */
export const TILE_DEG = 1;
const SCALE = 10000;
const KEEP = 8;

type LatLng = { lat: number; lng: number };
/** [id, index in PLACE_KINDS, name or 0, opening hours or 0, lines as x, y, dx, dy..., where it is (quarries without a name)] */
export type TileRow = [number, number, string | 0, string | 0, number[][], string?];
export interface TileFile {
  v: string;
  p: TileRow[];
}

/** Files that can hold something within the radius. */
export function tilesFor(center: LatLng, radiusMeters: number): string[] {
  const dLat = radiusMeters / 110540;
  const dLng = radiusMeters / (111320 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2));
  const cell = (v: number) => Math.floor(v / TILE_DEG);
  const out: string[] = [];
  for (let x = cell(center.lng - dLng); x <= cell(center.lng + dLng); x++) {
    for (let y = cell(center.lat - dLat); y <= cell(center.lat + dLat); y++) out.push(`${x}_${y}`);
  }
  return out;
}

export function readTile(name: string, file: TileFile): StoredPlace[] {
  const [x0, y0] = name.split("_").map((v) => Number(v) * TILE_DEG);
  return file.p.flatMap(([id, kindIndex, title, hours, rows, near]): StoredPlace[] => {
    const kind = PLACE_KINDS[kindIndex];
    if (!kind) return [];
    const lines = rows.map((row) => {
      const line: LatLng[] = [];
      let x = 0;
      let y = 0;
      for (let i = 0; i + 1 < row.length; i += 2) {
        x += row[i];
        y += row[i + 1];
        line.push({ lat: y0 + y / SCALE, lng: x0 + x / SCALE });
      }
      return line;
    });
    return [{ id, kind, ...(title && { name: title }), ...(hours && { hours }), ...(near && { near }), lines }];
  });
}

const loaded = new Map<string, Promise<StoredPlace[]>>();

function loadTile(name: string): Promise<StoredPlace[]> {
  const known = loaded.get(name);
  if (known) return known;
  const request = (async () => {
    const res = await fetch(`/places/${name}.json`);
    // No file: open sea or outside Brazil. The site answers those addresses with its own page.
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!res.headers.get("content-type")?.includes("json")) return [];
    return readTile(name, (await res.json()) as TileFile);
  })();
  loaded.set(name, request);
  request.catch(() => loaded.delete(name)); // try again next time
  const oldest = loaded.keys().next().value;
  if (loaded.size > KEEP && oldest !== undefined) loaded.delete(oldest);
  return request;
}

export async function loadPlaces(center: LatLng, radiusMeters: number): Promise<PowerPlace[]> {
  const tiles = await Promise.all(tilesFor(center, radiusMeters).map(loadTile));
  return nearestPlaces(tiles.flat(), center, radiusMeters);
}
