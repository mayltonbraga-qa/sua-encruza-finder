import { detectCrossings, type OsmElement } from "../src/lib/overpass.ts";

const O = { lat: -22.36, lng: -46.94 };
const M = 1 / 111320; // ~1 m in degrees of latitude
const mk = (id: number, dy: number, dx: number) => ({ id, lat: O.lat + dy * M, lon: O.lng + dx * M * 1.08 });
function way(id: number, pts: [number, number, number][], tags: Record<string, string>): OsmElement {
  return {
    type: "way", id, nodes: pts.map((p) => p[0]),
    geometry: pts.map(([n, dy, dx]) => { const m = mk(n, dy, dx); return { lat: m.lat, lon: m.lon }; }),
    tags,
  };
}
let fails = 0;
const check = (name: string, got: any, want: any) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
const sum = (r: any[]) => r.map((c) => `${c.type}/${c.degree}`);

// 1) Two continuous streets crossing = 2 ways, 4 directions. Old code: 0 results.
check("cruz, two continuous ways", sum(detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0], [12, 50, 0]], { highway: "residential", name: "Rua A" }),
  way(2, [[20, 0, -50], [11, 0, 0], [21, 0, 50]], { highway: "residential", name: "Rua B" }),
], O, 500)), ["cruz/4"]);

// 2) T: continuous main street + side street that ends. Old code: 0 results.
check("T, through road + side road", sum(detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0], [12, 50, 0]], { highway: "residential", name: "Rua A" }),
  way(2, [[11, 0, 0], [21, 0, 50]], { highway: "residential", name: "Rua B" }),
], O, 500)), ["t/3"]);

// 3) Plain bend where two ways join = not a crossing.
check("curve ignored", sum(detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0]], { highway: "residential" }),
  way(2, [[11, 0, 0], [12, 0, 50]], { highway: "residential" }),
], O, 500)), []);

// 4) Divided avenue (two one-way carriageways 14 m apart) with a street crossing both:
//    should be ONE cruz, not two Ts / a 6-arm star.
check("divided avenue merged to one cruz", sum(detectCrossings([
  way(1, [[10, -60, -7], [11, 0, -7], [12, 60, -7]], { highway: "primary", oneway: "yes", name: "Av. X" }),
  way(2, [[20, 60, 7], [21, 0, 7], [22, -60, 7]], { highway: "primary", oneway: "yes", name: "Av. X" }),
  way(3, [[30, 0, -60], [11, 0, -7], [21, 0, 7], [31, 0, 60]], { highway: "residential", name: "Rua C" }),
], O, 500)), ["cruz/4"]);

// 5) Five directions -> multipla.
check("multipla, 5 arms", sum(detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0], [12, 50, 0]], { highway: "tertiary" }),
  way(2, [[20, 0, -50], [11, 0, 0], [21, 0, 50]], { highway: "tertiary" }),
  way(3, [[11, 0, 0], [30, 40, 40]], { highway: "tertiary" }),
], O, 500)), ["multipla/5"]);

// 6) Outside the radius is dropped (old code did not filter this).
check("radius filter", detectCrossings([
  way(1, [[10, 580, -50], [11, 600, 0], [12, 650, 50]], { highway: "residential" }),
  way(2, [[11, 600, 0], [21, 600, 50]], { highway: "residential" }),
], O, 500).length, 0);

// 7) Busy flag + names.
const r = detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0], [12, 50, 0]], { highway: "primary", name: "Av. Grande" }),
  way(2, [[11, 0, 0], [21, 0, 50]], { highway: "residential", name: "Rua Pequena" }),
], O, 500)[0];
check("busy => not isolated, names kept", [r.isolated, r.streets], [false, ["Av. Grande", "Rua Pequena"]]);

// 8) Quiet streets => isolated.
const q = detectCrossings([
  way(1, [[10, -50, 0], [11, 0, 0], [12, 50, 0]], { highway: "residential" }),
  way(2, [[11, 0, 0], [21, 0, 50]], { highway: "living_street" }),
], O, 500)[0];
check("quiet => isolated", q.isolated, true);

// 9) Also works with the old-style response (separate node elements, no geometry).
const nodes: OsmElement[] = [[10,-50,0],[11,0,0],[12,50,0],[21,0,50]].map(([id,dy,dx]) => ({ type: "node" as const, id, ...(({lat,lon}) => ({lat,lon}))(mk(id,dy,dx)) }));
check("node-element format", sum(detectCrossings([...nodes,
  { type: "way", id: 1, nodes: [10, 11, 12], tags: { highway: "residential" } },
  { type: "way", id: 2, nodes: [11, 21], tags: { highway: "residential" } },
], O, 500)), ["t/3"]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
