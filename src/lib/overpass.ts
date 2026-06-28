import { classifyDegree, haversine, type Crossing } from "./crossings";

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const BUSY_HIGHWAYS = new Set(["motorway", "trunk", "primary", "secondary"]);

interface OsmElement {
  type: "node" | "way";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

interface OsmResponse {
  elements: OsmElement[];
}

export async function fetchCrossings(
  center: { lat: number; lng: number },
  radiusMeters: number,
): Promise<Crossing[]> {
  const query = `[out:json][timeout:25];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street|road|track)$"]
     ["area"!~"yes"]
     (around:${Math.round(radiusMeters)},${center.lat},${center.lng});
);
(._;>;);
out body;`;

  let data: OsmResponse | undefined;
  let lastError: unknown;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      data = (await res.json()) as OsmResponse;
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (!data) throw lastError instanceof Error ? lastError : new Error("Overpass indisponível");

  const nodes = new Map<number, { lat: number; lng: number }>();
  const ways: OsmElement[] = [];
  for (const el of data.elements) {
    if (el.type === "node" && el.lat != null && el.lon != null) {
      nodes.set(el.id, { lat: el.lat, lng: el.lon });
    } else if (el.type === "way" && el.nodes) {
      ways.push(el);
    }
  }

  // For each node, count incident ways; capture endpoints as degree-1 too.
  const nodeWays = new Map<number, Set<number>>();
  const nodeStreets = new Map<number, Set<string>>();
  const nodeBusy = new Map<number, boolean>();
  for (const w of ways) {
    const ids = w.nodes!;
    const name = w.tags?.name || w.tags?.ref || w.tags?.highway || "via";
    const isBusy = BUSY_HIGHWAYS.has(w.tags?.highway || "");
    for (let i = 0; i < ids.length; i++) {
      const nid = ids[i];
      if (!nodeWays.has(nid)) nodeWays.set(nid, new Set());
      nodeWays.get(nid)!.add(w.id);
      if (!nodeStreets.has(nid)) nodeStreets.set(nid, new Set());
      nodeStreets.get(nid)!.add(name);
      if (isBusy) nodeBusy.set(nid, true);
    }
  }

  const crossings: Crossing[] = [];
  for (const [nid, wset] of nodeWays) {
    const degree = wset.size;
    if (degree < 3) continue; // only T, cross, multi
    const pos = nodes.get(nid);
    if (!pos) continue;
    const distance = haversine(center, pos);
    crossings.push({
      id: nid,
      lat: pos.lat,
      lng: pos.lng,
      degree,
      type: classifyDegree(degree),
      streets: Array.from(nodeStreets.get(nid) ?? []).slice(0, 4),
      distanceMeters: distance,
      isolated: !nodeBusy.get(nid),
    });
  }

  crossings.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0));
  return crossings.slice(0, 200);
}
