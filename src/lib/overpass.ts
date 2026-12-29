import { classifyDegree, haversine, type Crossing, type Traffic } from "./crossings";
import { cleanStreetName, isAccessWay } from "./street-label";

// Pure TypeScript, no DOM or React: this file can be reused as-is in the
// React Native (Expo) version of the app.

// Public, worldwide instances. (overpass.kumi.systems is now overpass.private.coffee: same service.)
// The main one allows only ~2 queries/minute per IP, so the others matter.
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const ENDPOINT_TIMEOUT_MS = 30000;
// Exported so tests can guard it: the query itself allows [timeout:25], and a
// slow-but-working mirror (maps.mail.ru answered a trivial query in 21 s on
// 2026-12-17) must not be killed by the client first. Keep this above 25 s.
export { ENDPOINT_TIMEOUT_MS };

// --- Traffic estimate ("pouca movimentação") -------------------------------
// OpenStreetMap has no traffic counts, so we estimate from the road types.
/** Weight per OSM highway class; >= BUSY_WEIGHT_MIN counts as a busy road. */
const BASE_WEIGHT: Record<string, number> = {
  trunk: 5, primary: 4, secondary: 3, tertiary: 2,
  unclassified: 1, residential: 1, road: 1,
  living_street: 0, service: 0, track: 0,
};
export const BUSY_WEIGHT_MIN = 3;
/** A busy road closer than this makes the crossing "média". */
export const BUSY_NEAR_M = 80;
/** How far we look for busy roads (also reported to the user). */
export const BUSY_SEARCH_M = 150;
/** Extra data fetched around the search area so busy roads just outside it are seen. */
const BUSY_BUFFER_M = 120;

export function roadWeight(tags?: Record<string, string>): number {
  const hw = tags?.highway;
  if (!hw) return 0;
  let w = BASE_WEIGHT[hw] ?? 1;
  if (w >= 1) {
    const lanes = parseInt(tags?.lanes ?? "", 10);
    const speed = parseInt(tags?.maxspeed ?? "", 10);
    if ((Number.isFinite(lanes) && lanes >= 3) || (Number.isFinite(speed) && speed >= 60)) w += 1;
  }
  return Math.min(w, 5);
}

/** Grid index of road segments, to find the nearest one without scanning them all. */
class SegIndex<T = undefined> {
  private cellLat = 0.0015; // ~166 m, larger than BUSY_SEARCH_M
  private cellLng: number;
  private cells = new Map<string, Array<[LatLng, LatLng, T | undefined]>>();
  constructor(refLat: number) {
    this.cellLng = this.cellLat / Math.max(Math.cos((refLat * Math.PI) / 180), 0.2);
  }
  private key(i: number, j: number) {
    return `${i}:${j}`;
  }
  add(a: LatLng, b: LatLng, payload?: T) {
    const i0 = Math.floor(Math.min(a.lat, b.lat) / this.cellLat);
    const i1 = Math.floor(Math.max(a.lat, b.lat) / this.cellLat);
    const j0 = Math.floor(Math.min(a.lng, b.lng) / this.cellLng);
    const j1 = Math.floor(Math.max(a.lng, b.lng) / this.cellLng);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = this.key(i, j);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push([a, b, payload]);
      }
    }
  }
  /** The nearest segment (distance in meters + what was stored with it), or null if none within maxM. */
  nearest(p: LatLng, maxM: number): { dist: number; payload: T | undefined } | null {
    const ci = Math.floor(p.lat / this.cellLat);
    const cj = Math.floor(p.lng / this.cellLng);
    const kx = 111320 * Math.cos((p.lat * Math.PI) / 180);
    const ky = 110540;
    let best = Infinity;
    let bestPayload: T | undefined;
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        for (const [a, b, payload] of this.cells.get(this.key(i, j)) ?? []) {
          const ax = (a.lng - p.lng) * kx, ay = (a.lat - p.lat) * ky;
          const bx = (b.lng - p.lng) * kx, by = (b.lat - p.lat) * ky;
          const dx = bx - ax, dy = by - ay;
          const len2 = dx * dx + dy * dy;
          const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
          const d = Math.hypot(ax + t * dx, ay + t * dy);
          if (d < best) {
            best = d;
            bestPayload = payload;
          }
        }
      }
    }
    return best <= maxM ? { dist: best, payload: bestPayload } : null;
  }
}

/** Junction nodes closer than this (along the road) are merged into one crossing. */
export const MERGE_DISTANCE_M = 25;
/** Arms leaving a merged crossing within this angle are the same road (divided avenues). */
const SAME_ARM_ANGLE_DEG = 35;
const MAX_RESULTS = 200;
const MAX_RADIUS_M = 5500; // 5 km search + margin used by the cache grid

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number } | null>;
  tags?: Record<string, string>;
  members?: Array<{ type: string; lat?: number; lon?: number; geometry?: Array<{ lat: number; lon: number } | null> }>;
}

interface OsmResponse {
  elements: OsmElement[];
}

type LatLng = { lat: number; lng: number };

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------

export function buildQuery(center: LatLng, radiusMeters: number): string {
  const r = Math.round(Math.min(Math.max(radiusMeters, 50), MAX_RADIUS_M));
  // Only streets cars/people actually use: no motorways or slip roads (_link),
  // no driveways / parking aisles / private roads. `out geom` returns the
  // coordinates inline, so there is no second pass for nodes.
  return `[out:json][timeout:25];
way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|track)$"]
  ["area"!="yes"]
  ["access"!~"^(private|customers)$"]
  ["service"!~"^(driveway|parking_aisle|drive-through|emergency_access|yard|spur|siding|crossover)$"]
  (around:${r},${center.lat},${center.lng});
out geom qt;`;
}

/** Same streets (or both unnamed) this close = the same crossing mapped twice. */
export const DUPLICATE_DISTANCE_M = 20;
/**
 * Two crossings that share 2+ street names this close are ONE crossing drawn in pieces
 * (avenues with a wide median, split carriageways, a roundabout between the streets).
 */
export const SAME_STREETS_MERGE_M = 90;

const TRAFFIC_RANK: Record<Traffic, number> = { baixa: 0, media: 1, alta: 2 };

const sharesTwoNames = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length >= 2;
const nameKey = (c: Crossing) => [...c.streets].sort().join("|");

/** Merges pieces of the same crossing, then recomputes the distances and the order. */
export function mergeDuplicates(list: Crossing[], center: LatLng): Crossing[] {
  type Merged = Crossing & { _n: number };
  const kept: Merged[] = [];
  const cellLat = 0.001; // ~111 m, larger than SAME_STREETS_MERGE_M
  const cellLng = cellLat / Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2);
  const buckets = new Map<string, Merged[]>();
  const cellOf = (c: LatLng) => [Math.floor(c.lat / cellLat), Math.floor(c.lng / cellLng)] as const;

  for (const c of list) {
    const [ci, cj] = cellOf(c);
    let match: Merged | undefined;
    for (let i = ci - 1; i <= ci + 1 && !match; i++) {
      for (let j = cj - 1; j <= cj + 1 && !match; j++) {
        match = buckets.get(`${i}:${j}`)?.find((k) => {
          const d = haversine(k, c);
          if (d <= DUPLICATE_DISTANCE_M && nameKey(k) === nameKey(c)) return true;
          return d <= SAME_STREETS_MERGE_M && sharesTwoNames(k.streets, c.streets);
        });
      }
    }
    if (match) {
      const n = match._n + 1;
      match.lat = (match.lat * match._n + c.lat) / n;
      match.lng = (match.lng * match._n + c.lng) / n;
      match._n = n;
      match.streets = Array.from(new Set([...match.streets, ...c.streets])).slice(0, 4);
      match.degree = Math.max(match.degree, c.degree);
      match.type = classifyDegree(match.degree);
      match.id = Math.min(match.id, c.id);
      match.roadClasses = Array.from(new Set([...(match.roadClasses ?? []), ...(c.roadClasses ?? [])]));
      match.roundabout = match.roundabout || c.roundabout;
      match.nearStreet = match.nearStreet ?? c.nearStreet;
      const worse = TRAFFIC_RANK[c.traffic ?? "baixa"] > TRAFFIC_RANK[match.traffic ?? "baixa"] ? c.traffic : match.traffic;
      match.traffic = worse;
      match.isolated = worse === "baixa";
      match.busyNearMeters =
        match.busyNearMeters != null && c.busyNearMeters != null ? Math.min(match.busyNearMeters, c.busyNearMeters) : (match.busyNearMeters ?? c.busyNearMeters);
      continue;
    }
    const m: Merged = { ...c, _n: 1 };
    kept.push(m);
    const key = `${ci}:${cj}`;
    const b = buckets.get(key);
    if (b) b.push(m);
    else buckets.set(key, [m]);
  }

  return kept
    .map(({ _n, ...c }) => ({ ...c, distanceMeters: haversine(center, c) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/** Overpass sometimes answers with an XML/HTML error page instead of JSON. */
export function describeXmlError(text: string): string {
  // The real error is usually in <remark>, but some error pages have none:
  // private.coffee's broken-database page only carries the OSM attribution
  // plus "<strong>Error</strong>: runtime error: open64: ...". The
  // attribution ("The data included in this document is from
  // www.openstreetmap.org...") is NOT the error, so strip it before looking
  // for the cause — otherwise the user sees the license text instead of why
  // the search failed (that is what happened on 2026-12-17).
  const remark = text.match(/<remark>([\s\S]*?)<\/remark>/i)?.[1]?.trim();
  const plain = text
    .replace(/<[^>]+>/g, " ")
    .replace(/The data included in this document is from www\.openstreetmap\.org\. The data is made available under ODbL\./gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const candidate =
    remark && !/openstreetmap\.org/i.test(remark) ? remark : plain;
  const found =
    candidate.match(/(?:error\s*:)?\s*(runtime error:[\s\S]*)/i)?.[1] ??
    candidate.replace(/^OSM3S Response\s*/i, "");
  // Short on purpose: one reason per host is joined into a single error, and
  // the toast only shows ~450 chars — a long dump gets cut mid-word.
  const snippet = found
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50)
    .replace(/\s+\S*$/, "");
  return `servidor devolveu erro (${snippet || "página de erro"})`;
}

export async function fetchCrossings(
  center: LatLng,
  radiusMeters: number,
  limit: number = MAX_RESULTS,
): Promise<Crossing[]> {
  // Query a bit wider than we report, so busy roads just outside the area are still seen.
  const elements = await runOverpass(buildQuery(center, radiusMeters + BUSY_BUFFER_M));
  return detectCrossings(elements, center, Math.min(radiusMeters, MAX_RADIUS_M), limit);
}

/** Sends one query to the public servers and returns the raw map elements. */
export async function runOverpass(query: string): Promise<OsmElement[]> {
  // Hedge slow mirrors instead of waiting up to 30 seconds on each in sequence.
  // A quick first answer avoids the other requests; the winner cancels the rest.
  const winner = new AbortController();
  const errors: string[] = [];
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  if (typeof window === "undefined") headers["User-Agent"] = "SuaEncruza/1.0 (app de encruzilhadas; Brasil)";

  const attempts = ENDPOINTS.map(async (url, index): Promise<OsmResponse> => {
    const ctrl = new AbortController();
    const cancel = () => ctrl.abort();
    winner.signal.addEventListener("abort", cancel, { once: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (index > 0) {
        await new Promise<void>((resolve, reject) => {
          const stop = () => { clearTimeout(delay); reject(new Error("cancelado")); };
          const delay = setTimeout(() => {
            ctrl.signal.removeEventListener("abort", stop);
            resolve();
          }, index * 1500);
          ctrl.signal.addEventListener("abort", stop, { once: true });
        });
      }
      timer = setTimeout(() => ctrl.abort(), ENDPOINT_TIMEOUT_MS);
      const res = await fetch(url, {
        method: "POST", headers,
        body: "data=" + encodeURIComponent(query), signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (text.trimStart().startsWith("<")) throw new Error(describeXmlError(text));
      const json = JSON.parse(text) as OsmResponse & { remark?: string };
      if (!json || !Array.isArray(json.elements)) throw new Error("resposta inválida");
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
        throw new Error("resposta incompleta");
      }
      return json;
    } catch (e) {
      const why = e instanceof Error ? (e.name === "AbortError" ? "tempo esgotado" : e.message) : "erro";
      errors[index] = `${new URL(url).hostname}: ${why}`;
      throw e;
    } finally {
      clearTimeout(timer);
      winner.signal.removeEventListener("abort", cancel);
    }
  });
  let data: OsmResponse;
  try {
    data = await Promise.any(attempts);
  } catch {
    throw new Error(`Overpass indisponível (${errors.join("; ")})`);
  } finally {
    winner.abort();
  }

  return data.elements;
}

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

function bearing(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Number of distinct directions in a list of bearings, merging ones closer than `tol` degrees. */
function countDirections(bearings: number[], tol: number): number {
  if (bearings.length <= 1) return bearings.length;
  const sorted = [...bearings].sort((x, y) => x - y);
  let groups = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] > tol) groups++;
  }
  // wrap-around (e.g. 355° and 5° are the same direction)
  if (groups > 1 && sorted[0] + 360 - sorted[sorted.length - 1] <= tol) groups--;
  return groups;
}

/**
 * Finds crossings in raw Overpass data.
 *
 * The key point: a crossing is a node where 3+ road *segments* meet, NOT a node
 * shared by 3+ OSM ways. In OSM a continuous street is usually a single way, so
 * two streets crossing share a node but are only 2 ways. We therefore count the
 * distinct neighbouring nodes (the directions you can leave in).
 */
export function detectCrossings(
  elements: OsmElement[],
  center: LatLng,
  radiusMeters: number,
  limit: number = MAX_RESULTS,
): Crossing[] {
  const coords = new Map<number, LatLng>();
  const ways: OsmElement[] = [];

  for (const el of elements) {
    if (el.type === "node" && el.lat != null && el.lon != null) {
      coords.set(el.id, { lat: el.lat, lng: el.lon });
    } else if (el.type === "way" && el.nodes && el.nodes.length >= 2) {
      // Entrances to shopping centres / garages are not crossroads: leave them out of the graph entirely.
      if (isAccessWay(el.tags)) continue;
      ways.push(el);
      if (el.geometry) {
        el.nodes.forEach((nid, i) => {
          const g = el.geometry?.[i];
          if (g) coords.set(nid, { lat: g.lat, lng: g.lon });
        });
      }
    }
  }

  // 1. Graph: neighbours (directions) and ways per node.
  const neighbors = new Map<number, Set<number>>();
  const nodeWays = new Map<number, Set<number>>();
  const roundaboutNodes = new Set<number>();
  const addNeighbor = (a: number, b: number) => {
    let s = neighbors.get(a);
    if (!s) neighbors.set(a, (s = new Set()));
    s.add(b);
  };
  for (const w of ways) {
    const ids = w.nodes;
    if (!ids) continue;
    const isRound = w.tags?.junction === "roundabout" || w.tags?.junction === "circular";
    for (let i = 0; i < ids.length; i++) {
      let s = nodeWays.get(ids[i]);
      if (!s) nodeWays.set(ids[i], (s = new Set()));
      s.add(w.id);
      if (isRound) roundaboutNodes.add(ids[i]);
      if (i > 0 && ids[i - 1] !== ids[i]) {
        addNeighbor(ids[i - 1], ids[i]);
        addNeighbor(ids[i], ids[i - 1]);
      }
    }
  }

  // 2. Junction nodes: 3+ directions, shared by at least 2 different ways.
  const junctions = new Set<number>();
  for (const [nid, nb] of neighbors) {
    if (nb.size >= 3 && (nodeWays.get(nid)?.size ?? 0) >= 2) junctions.add(nid);
  }

  // 3. Merge junctions that are really one crossing (divided avenues, small
  //    roundabouts): walk each way and union consecutive junctions that are
  //    within MERGE_DISTANCE_M along the road.
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (true) {
      const next = parent.get(r);
      if (next == null || next === r) break;
      r = next;
    }
    parent.set(x, r);
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(Math.max(ra, rb), Math.min(ra, rb)); // smallest id is the root
  };
  for (const j of junctions) parent.set(j, j);

  const internalArms = new Map<number, Set<number>>(); // junction -> neighbours that lead to a merged junction
  const addInternal = (j: number, n: number) => {
    let s = internalArms.get(j);
    if (!s) internalArms.set(j, (s = new Set()));
    s.add(n);
  };
  for (const w of ways) {
    const ids = w.nodes;
    if (!ids) continue;
    let last = -1;
    let acc = 0;
    for (let i = 0; i < ids.length; i++) {
      if (i > 0) {
        const p = coords.get(ids[i - 1]);
        const c = coords.get(ids[i]);
        acc += p && c ? haversine(p, c) : Infinity;
      }
      if (!junctions.has(ids[i])) continue;
      if (last >= 0 && ids[last] !== ids[i] && acc <= MERGE_DISTANCE_M) {
        union(ids[last], ids[i]);
        addInternal(ids[last], ids[last + 1]);
        addInternal(ids[i], ids[i - 1]);
      }
      last = i;
      acc = 0;
    }
  }

  // Busy-road index (for the traffic estimate).
  const busyIndex = new SegIndex<undefined>(center.lat);
  // Every named street, to label crossings that have no name of their own ("perto de Rua X").
  const nameIndex = new SegIndex<string>(center.lat);
  for (const w of ways) {
    const busyWay = roadWeight(w.tags) >= BUSY_WEIGHT_MIN;
    const streetName = w.tags?.name ? cleanStreetName(w.tags.name) : undefined;
    if (!busyWay && !streetName) continue;
    const ids = w.nodes;
    if (!ids) continue;
    for (let i = 1; i < ids.length; i++) {
      const a = coords.get(ids[i - 1]);
      const b = coords.get(ids[i]);
      if (!a || !b) continue;
      if (busyWay) busyIndex.add(a, b);
      if (streetName) nameIndex.add(a, b, streetName);
    }
  }

  // 4. Build one Crossing per cluster.
  const clusters = new Map<number, number[]>();
  for (const j of junctions) {
    const root = find(j);
    let m = clusters.get(root);
    if (!m) clusters.set(root, (m = []));
    m.push(j);
  }

  const wayById = new Map(ways.map((w) => [w.id, w]));
  const crossings: Crossing[] = [];

  for (const [root, members] of clusters) {
    const pts = members.map((m) => coords.get(m)).filter((p): p is LatLng => !!p);
    if (pts.length === 0) continue;
    const pos = {
      lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
      lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length,
    };
    const distance = haversine(center, pos);
    if (distance > radiusMeters) continue;

    // Directions leaving the crossing.
    let degree: number;
    if (members.length === 1) {
      const first = members[0];
      degree = first == null ? 0 : (neighbors.get(first)?.size ?? 0);
    } else {
      const bearings: number[] = [];
      for (const m of members) {
        for (const n of neighbors.get(m) ?? []) {
          if (internalArms.get(m)?.has(n)) continue;
          const np = coords.get(n);
          if (np) bearings.push(bearing(pos, np));
        }
      }
      degree = countDirections(bearings, SAME_ARM_ANGLE_DEG);
    }
    if (degree < 3) continue;

    const names = new Set<string>();
    const classes = new Set<string>();
    let incident = 0; // heaviest road meeting here
    let round = false;
    for (const m of members) {
      if (roundaboutNodes.has(m)) round = true;
      for (const wid of nodeWays.get(m) ?? []) {
        const w = wayById.get(wid);
        const hw = w?.tags?.highway;
        if (hw) classes.add(hw);
        incident = Math.max(incident, roadWeight(w?.tags));
        const rawName = w?.tags?.name || w?.tags?.ref;
        if (rawName) names.add(cleanStreetName(rawName));
      }
    }

    const nearestBusy = busyIndex.nearest(pos, BUSY_SEARCH_M);
    const nearest = nearestBusy ? nearestBusy.dist : null;
    const traffic: Traffic =
      incident >= BUSY_WEIGHT_MIN ? "alta"
      : incident === 2 || (nearest != null && nearest <= BUSY_NEAR_M) ? "media"
      : "baixa";

    crossings.push({
      id: root,
      lat: pos.lat,
      lng: pos.lng,
      degree,
      type: classifyDegree(degree),
      streets: Array.from(names).slice(0, 4),
      distanceMeters: distance,
      isolated: traffic === "baixa",
      traffic,
      busyNearMeters: traffic !== "alta" && nearest != null ? Math.round(nearest) : undefined,
      roadClasses: Array.from(classes),
      roundabout: round || undefined,
      // an unnamed crossing is labelled by the closest named street (within 120 m)
      nearStreet: names.size === 0 ? nameIndex.nearest(pos, 120)?.payload : undefined,
    });
  }

  crossings.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  return mergeDuplicates(crossings, center).filter((c) => (c.distanceMeters ?? 0) <= radiusMeters).slice(0, limit);
}
