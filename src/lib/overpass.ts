import { classifyDegree, haversine, type Crossing } from "./crossings";

// Pure TypeScript, no DOM or React: this file can be reused as-is in the
// React Native (Expo) version of the app.

// Mirrors in order of reliability. Overpass answers 406/429/403 to requests it
// does not recognise, so a mirror that is blocked today may be the only one
// working tomorrow — always try them all before giving up.
const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

/** Overpass rejects requests without a descriptive User-Agent (406/429). */
const USER_AGENT = "SuaEncruza/1.0 (https://sua-encruza-finder.lovable.app)";

/** Statuses worth trying again on the same mirror after a short wait. */
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);
const ATTEMPTS_PER_ENDPOINT = 2;
const BACKOFF_MS = [0, 1500];
const REQUEST_TIMEOUT_MS = 25000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Roads considered "busy" (used for the "pouca movimentação" filter). */
const BUSY_HIGHWAYS = new Set(["trunk", "primary", "secondary"]);

/** Junction nodes closer than this (along the road) are merged into one crossing. */
export const MERGE_DISTANCE_M = 25;
/** Arms leaving a merged crossing within this angle are the same road (divided avenues). */
const SAME_ARM_ANGLE_DEG = 35;
const MAX_RESULTS = 200;
const MAX_RADIUS_M = 5500; // 5 km search + margin used by the cache grid

export interface OsmElement {
  type: "node" | "way";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  geometry?: Array<{ lat: number; lon: number } | null>;
  tags?: Record<string, string>;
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
  ["access"!="private"]
  ["service"!~"^(driveway|parking_aisle|drive-through|emergency_access)$"]
  (around:${r},${center.lat},${center.lng});
out geom;`;
}

export async function fetchCrossings(
  center: LatLng,
  radiusMeters: number,
  limit: number = MAX_RESULTS,
): Promise<Crossing[]> {
  const query = buildQuery(center, radiusMeters);
  let lastError: unknown;

  for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_ENDPOINT; attempt++) {
      if (BACKOFF_MS[attempt]) await sleep(BACKOFF_MS[attempt]);

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": USER_AGENT,
          },
          body: "data=" + encodeURIComponent(query),
          signal: ctrl.signal,
        });

        if (!res.ok) {
          lastError = new Error(`Overpass ${res.status}`);
          // A hard rejection (403/406) will not change on a second try: move on.
          if (!RETRYABLE_STATUS.has(res.status)) break;
          continue;
        }

        const text = await res.text();
        let json: OsmResponse & { remark?: string };
        try {
          json = JSON.parse(text) as OsmResponse & { remark?: string };
        } catch {
          // Mirrors answer 200 with an HTML error page when they are down.
          lastError = new Error("Overpass sem dados");
          break;
        }
        if (!Array.isArray(json.elements)) {
          lastError = new Error("Overpass sem dados");
          break;
        }
        // Overpass answers 200 with a partial result when it runs out of time/memory.
        if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
          lastError = new Error(`Overpass incompleto: ${json.remark}`);
          break;
        }

        return detectCrossings(json.elements, center, Math.min(radiusMeters, MAX_RADIUS_M), limit);
      } catch (e) {
        lastError = e;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Overpass indisponível");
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
      ways.push(el);
      if (el.geometry) {
        el.nodes.forEach((nid, i) => {
          const g = el.geometry![i];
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
    const ids = w.nodes!;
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
    while (parent.get(r) !== r) r = parent.get(r)!;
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
    const ids = w.nodes!;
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
      degree = neighbors.get(members[0])!.size;
    } else {
      const bearings: number[] = [];
      for (const m of members) {
        for (const n of neighbors.get(m)!) {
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
    let busy = false;
    let round = false;
    for (const m of members) {
      if (roundaboutNodes.has(m)) round = true;
      for (const wid of nodeWays.get(m) ?? []) {
        const w = wayById.get(wid);
        const hw = w?.tags?.highway;
        if (hw) {
          classes.add(hw);
          if (BUSY_HIGHWAYS.has(hw)) busy = true;
        }
        const name = w?.tags?.name || w?.tags?.ref;
        if (name) names.add(name);
      }
    }

    crossings.push({
      id: root,
      lat: pos.lat,
      lng: pos.lng,
      degree,
      type: classifyDegree(degree),
      streets: Array.from(names).slice(0, 4),
      distanceMeters: distance,
      isolated: !busy,
      roadClasses: Array.from(classes),
      roundabout: round || undefined,
    });
  }

  crossings.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  return crossings.slice(0, limit);
}
