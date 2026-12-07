import { detectCrossings, roadWeight, type OsmElement } from "../src/lib/overpass.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// meters -> degrees at a given latitude
function scene(lat0: number) {
  const O = { lat: lat0, lng: -46.94 };
  const pt = (dy: number, dx: number) => ({ lat: O.lat + dy / 111000, lon: O.lng + dx / (111320 * Math.cos((lat0 * Math.PI) / 180)) });
  let nid = 1000;
  const way = (id: number, pts: Array<[number, number] | number>, tags: Record<string, string>): OsmElement => {
    // entries are [dy,dx] or a shared node id placeholder (not used here)
    const ids: number[] = [];
    const geom: Array<{ lat: number; lon: number }> = [];
    for (const p of pts as Array<[number, number, number?]>) {
      ids.push(p[2] ?? nid++);
      geom.push(pt(p[0], p[1]));
    }
    return { type: "way", id, nodes: ids, geometry: geom, tags };
  };
  // two residential streets crossing at the origin (shared node 1)
  const cross = (t1: Record<string, string>, t2: Record<string, string>): OsmElement[] => [
    way(1, [[-30, 0, 10], [0, 0, 1], [30, 0, 11]], t1),
    way(2, [[0, -30, 12], [0, 0, 1], [0, 30, 13]], t2),
  ];
  const run = (els: OsmElement[]) => detectCrossings(els, O, 500)[0];
  return { way, cross, run };
}
const RES = { highway: "residential" };

{
  const { cross, run, way } = scene(-22.36);
  const a = run(cross(RES, RES));
  check("A. quiet streets alone -> baixa", [a.traffic, a.isolated, a.busyNearMeters], ["baixa", true, undefined]);

  const b = run([...cross(RES, RES), way(9, [[40, -200], [40, 200]], { highway: "primary" })]);
  check("B. primary 40 m away -> media", [b.traffic, b.isolated], ["media", false]);
  check("B. distance to busy road reported (~40 m)", Math.abs(b.busyNearMeters! - 40) <= 2, true);

  const c = run([...cross(RES, RES), way(9, [[200, -300], [200, 300]], { highway: "primary" })]);
  check("C. primary 200 m away -> still baixa", [c.traffic, c.busyNearMeters], ["baixa", undefined]);

  const c2 = run([...cross(RES, RES), way(9, [[120, -300], [120, 300]], { highway: "secondary" })]);
  check("C2. secondary 120 m away -> baixa, but reported", [c2.traffic, c2.busyNearMeters != null && Math.abs(c2.busyNearMeters - 120) <= 3], ["baixa", true]);

  const d = run(cross({ highway: "primary" }, RES));
  check("D. primary meets here -> alta", [d.traffic, d.isolated, d.busyNearMeters], ["alta", false, undefined]);

  const e = run(cross({ highway: "tertiary" }, RES));
  check("E. tertiary meets here -> media", e.traffic, "media");

  const f = run(cross({ highway: "tertiary", lanes: "3" }, RES));
  check("F. tertiary with 3 lanes -> alta", f.traffic, "alta");

  const g = run(cross({ highway: "living_street" }, { highway: "service" }));
  check("G. living_street + service -> baixa", g.traffic, "baixa");

  const h = run(cross({ highway: "residential", maxspeed: "60" }, RES));
  check("H. residential posted 60 km/h -> media", h.traffic, "media");
}
{
  // grid cell scaling with latitude: same 40 m geometry at -60° must still be found
  const { cross, run, way } = scene(-60);
  const i = run([...cross(RES, RES), way(9, [[40, -200], [40, 200]], { highway: "primary" })]);
  check("I. works at high latitude too", [i.traffic, Math.abs(i.busyNearMeters! - 40) <= 2], ["media", true]);
}
{
  // Busy road running N-S to the EAST at 100-148 m, at -60° latitude (where a degree of
  // longitude is half as long): the grid must be scaled by latitude to still find it.
  const { cross, run, way } = scene(-60);
  const found = [100, 120, 140, 148].map((dx) => {
    const k = run([...cross(RES, RES), way(9, [[-300, dx], [300, dx]], { highway: "primary" })]);
    return k.busyNearMeters != null && Math.abs(k.busyNearMeters - dx) <= 3;
  });
  check("I2. busy road 100-148 m east at high latitude is found", found, [true, true, true, true]);
}
{
  // a busy road that is far in the other direction must not leak in
  const { cross, run, way } = scene(-22.36);
  const j = run([...cross(RES, RES), way(9, [[-100, -200], [-100, 200]], { highway: "trunk" })]);
  check("J. trunk 100 m away -> baixa (beyond 80 m)", [j.traffic, j.busyNearMeters != null], ["baixa", true]);
}
check("roadWeight basics", [roadWeight({ highway: "primary" }), roadWeight({ highway: "service" }), roadWeight({ highway: "service", lanes: "4" }), roadWeight({ highway: "trunk", lanes: "4" }), roadWeight({})], [4, 0, 0, 5, 0]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
