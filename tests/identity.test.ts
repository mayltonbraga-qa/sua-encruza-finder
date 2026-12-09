import { crossingTitle } from "../src/lib/crossings.ts";
import { parseArea } from "../src/lib/geocode-utils.ts";
import { detectCrossings, type OsmElement } from "../src/lib/overpass.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---- title: same crossing -> same title, whatever the order the data arrives in
check("title: two streets, order-independent",
  [crossingTitle({ streets: ["Rua Henrique Coppi", "Rua Ângelo Bombo"] }), crossingTitle({ streets: ["Rua Ângelo Bombo", "Rua Henrique Coppi"] })],
  ["Rua Ângelo Bombo × Rua Henrique Coppi", "Rua Ângelo Bombo × Rua Henrique Coppi"]);
check("title: accents sort naturally (Á before B)", crossingTitle({ streets: ["Rua B", "Rua Á"] }), "Rua Á × Rua B");
check("title: one named street", crossingTitle({ streets: ["Av. Marechal Castelo Branco"] }), "Av. Marechal Castelo Branco × via sem nome");
check("title: none", crossingTitle({ streets: [] }), "Cruzamento sem nome");
check("title: 3+ streets", crossingTitle({ streets: ["C", "A", "B", "D"] }), "A × B +2");
check("title: repeated names collapse", crossingTitle({ streets: ["Rua A", "Rua A", " Rua B "] }), "Rua A × Rua B");
// two different crossings on the same street must NOT look alike in the list
check("list: same street, different cross streets are distinguishable",
  crossingTitle({ streets: ["Rua Henrique Coppi", "Rua X"] }) !== crossingTitle({ streets: ["Rua Henrique Coppi", "Rua Y"] }), true);

// ---- area (no house number)
const comps = [
  { long_name: "125", short_name: "125", types: ["street_number"] },
  { long_name: "Rua Henrique Coppi", short_name: "R. Henrique Coppi", types: ["route"] },
  { long_name: "Lot. Morro do Ouro", short_name: "Lot. Morro do Ouro", types: ["political", "sublocality", "sublocality_level_1"] },
  { long_name: "Mogi Guaçu", short_name: "Mogi Guaçu", types: ["administrative_area_level_2", "political"] },
  { long_name: "São Paulo", short_name: "SP", types: ["administrative_area_level_1", "political"] },
  { long_name: "13840-061", short_name: "13840-061", types: ["postal_code"] },
];
check("area: bairro, cidade - UF, no number/street/CEP", parseArea(comps), "Lot. Morro do Ouro, Mogi Guaçu - SP");
check("area: city only", parseArea(comps.filter((c) => !c.types.includes("sublocality"))), "Mogi Guaçu - SP");
check("area: nothing usable", [parseArea([]), parseArea(undefined)], [null, null]);

// ---- duplicates inside detectCrossings
const M = 1 / 111000;
const mk = (dy: number, dx: number) => ({ lat: -22.36 + dy * M, lon: -46.94 + (dx * M) / 0.926 });
function cross(idBase: number, dy: number, dx: number, nameA: string, nameB: string): OsmElement[] {
  const way = (id: number, pts: [number, number, number][], name: string): OsmElement => ({
    type: "way", id, nodes: pts.map((p) => p[2]), geometry: pts.map(([a, b]) => mk(a, b)), tags: { highway: "residential", name },
  });
  const c = idBase + 5;
  return [
    way(idBase + 1, [[dy - 40, dx, idBase + 2], [dy, dx, c], [dy + 40, dx, idBase + 3]], nameA),
    way(idBase + 4, [[dy, dx - 40, idBase + 6], [dy, dx, c], [dy, dx + 40, idBase + 7]], nameB),
  ];
}
const O = { lat: -22.36, lng: -46.94 };
check("same crossing mapped twice, 7 m apart -> one",
  detectCrossings([...cross(100, 0, 0, "Rua A", "Rua B"), ...cross(200, 5, 5, "Rua A", "Rua B")], O, 500).length, 1);
check("two crossings 7 m apart with DIFFERENT streets -> both kept",
  detectCrossings([...cross(100, 0, 0, "Rua A", "Rua B"), ...cross(200, 5, 5, "Rua C", "Rua D")], O, 500).length, 2);
check("same streets 60 m apart -> one crossing drawn in pieces (wide median)",
  detectCrossings([...cross(100, 0, 0, "Rua A", "Rua B"), ...cross(200, 60, 0, "Rua A", "Rua B")], O, 500).length, 1);
check("same streets but 150 m apart -> two different places, both kept",
  detectCrossings([...cross(100, 0, 0, "Rua A", "Rua B"), ...cross(200, 150, 0, "Rua A", "Rua B")], O, 500).length, 2);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
