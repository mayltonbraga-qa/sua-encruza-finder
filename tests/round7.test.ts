import fs from "node:fs";
import path from "node:path";
import { cleanStreetName, isAccessWay } from "../src/lib/street-label.ts";
import { crossingTitle, unnamedLegLabel } from "../src/lib/crossings.ts";
import { buildQuery, detectCrossings, type OsmElement } from "../src/lib/overpass.ts";
import { cacheKey } from "../src/lib/crossings-cache.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// =============== integrity: this is what would have caught the empty version.ts ===============
const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
const allFiles = ["src", "public", "tests", "docs"].flatMap(walk);
const empty = allFiles.filter((f) => fs.statSync(path.join(root, f)).size === 0);
check("no file in src/, public/, tests/ or docs/ is empty", empty, []);
const versionSrc = read("src/lib/version.ts");
check("version.ts really exports the version, the date and the label", [/export const APP_VERSION = "\d+\.\d+\.\d+";/.test(versionSrc), /export const BUILD_DATE = "\d{4}-\d{2}-\d{2}";/.test(versionSrc), versionSrc.includes("export const APP_VERSION_LABEL")], [true, true, true]);
check("critical files are not tiny stubs", ["src/routes/index.tsx", "src/lib/overpass.ts", "src/lib/crossings.ts", "src/components/PlaceSheet.tsx", "src/styles.css", "CHANGELOG.md"].every((f) => read(f).length > 500), true);

// =============== item 2: no template text in published code ===============
const srcFiles = walk("src").filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes(`${path.sep}ui${path.sep}`));
const placeholder = /\[(defina|preencha|inserir|colocar|nome aqui|seu e-?mail)[^\]\n]*\]|lorem ipsum|preencher aqui/i;
check("no template/placeholder text anywhere in src/", srcFiles.filter((f) => placeholder.test(read(f))), []);
const site = read("src/lib/site.ts");
const priv = read("src/routes/privacidade.tsx");
check("contact e-mail is the real one, shown as a mailto link", [site.includes('CONTACT_EMAIL = "suaencruza@gmail.com"'), priv.includes("mailto:${CONTACT_EMAIL}"), priv.includes("{CONTACT_EMAIL}")], [true, true, true]);

// =============== item 4: access roads are not crossroads ===============
const tags = (o: Record<string, string>) => o;
check("'Access to Shopping Center' service road is an access", isAccessWay(tags({ highway: "service", name: "Access to Shopping Center" })), true);
check("Portuguese access names on service roads", ["Acesso ao Shopping", "Entrada de Veículos", "Saída Garagem", "Garagem Norte", "Estacionamento Central"].map((name) => isAccessWay(tags({ highway: "service", name }))), [true, true, true, true, true]);
check("customers-only / delivery / permit service roads", ["customers", "delivery", "permit", "private"].map((access) => isAccessWay(tags({ highway: "service", access }))), [true, true, true, true]);
check("driveway / parking aisle / drive-through", ["driveway", "parking_aisle", "drive-through", "emergency_access"].map((service) => isAccessWay(tags({ highway: "service", service }))), [true, true, true, true]);
check("a real street called 'Acesso Norte' is NOT excluded (only service roads are matched by name)", isAccessWay(tags({ highway: "primary", name: "Acesso Norte" })), false);
check("an ordinary named service road stays", [isAccessWay(tags({ highway: "service", name: "Rua de Serviço Norte" })), isAccessWay(tags({ highway: "service" })), isAccessWay(tags({ highway: "residential", name: "Rua A" })), isAccessWay(undefined)], [false, false, false, false]);

const O = { lat: -22.36, lng: -46.94 };
const pt = (dy: number, dx: number) => ({ lat: O.lat + dy / 111000, lon: O.lng + dx / 102800 });
const way = (id: number, pts: [number, number, number][], t: Record<string, string>): OsmElement => ({ type: "way", id, nodes: pts.map((p) => p[2]), geometry: pts.map(([a, b]) => pt(a, b)), tags: t });
{
  const avenue = way(1, [[-60, 0, 10], [0, 0, 1], [60, 0, 11]], { highway: "residential", name: "Avenida Brasil" });
  const mall = (t: Record<string, string>) => way(2, [[0, 0, 1], [0, 60, 12]], t);
  check("shopping access meeting a street is NOT a crossing", detectCrossings([avenue, mall({ highway: "service", name: "Access to Shopping Center" })], O, 500).length, 0);
  check("customers-only access without a name is NOT a crossing either", detectCrossings([avenue, mall({ highway: "service", access: "customers" })], O, 500).length, 0);
  const ordinary = detectCrossings([avenue, mall({ highway: "service", name: "Rua de Serviço Norte" })], O, 500);
  check("an ordinary service road still makes a crossing", [ordinary.length, ordinary[0]?.streets], [1, ["Avenida Brasil", "Rua de Serviço Norte"]]);
}
{
  // a real crossing plus an access road joining one of its streets 100 m away
  const els = [
    way(1, [[-150, 0, 10], [0, 0, 1], [150, 0, 11]], { highway: "residential", name: "Rua A" }),
    way(2, [[0, -150, 12], [0, 0, 1], [0, 150, 13]], { highway: "residential", name: "Rua B" }),
    way(3, [[100, 0, 14], [100, 60, 15]], { highway: "service", name: "Access to Mall" }),
  ];
  // the access road joins Rua A at node 14 only if Rua A had a node there: give it one
  els[0] = way(1, [[-150, 0, 10], [0, 0, 1], [100, 0, 14], [150, 0, 11]], { highway: "residential", name: "Rua A" });
  const r = detectCrossings(els, O, 500);
  check("real crossing is kept, the mall entrance adds nothing", [r.length, r[0]?.type, r[0]?.degree, r[0]?.streets], [1, "cruz", 4, ["Rua A", "Rua B"]]);
  check("'Access to Mall' appears in no title", r.some((c) => /access/i.test(crossingTitle(c))), false);
}
{
  // an unnamed crossing near an access road and a real street: the label must use the real street
  const els = [
    way(1, [[-30, 0, 10], [0, 0, 1], [30, 0, 11]], { highway: "track" }),
    way(2, [[0, -30, 12], [0, 0, 1], [0, 30, 13]], { highway: "track" }),
    way(3, [[40, -80, 20], [40, 80, 21]], { highway: "service", name: "Access to Mall" }),
    way(4, [[90, -80, 22], [90, 80, 23]], { highway: "residential", name: "Rua das Flores" }),
  ];
  const r = detectCrossings(els, O, 500)[0];
  check("unnamed crossing is labelled with the real street, never the access road", [r.nearStreet, crossingTitle(r)], ["Rua das Flores", "Cruzamento sem nome · perto de Rua das Flores"]);
}
{
  const els = [
    way(1, [[-50, 0, 10], [0, 0, 1], [50, 0, 11]], { highway: "residential", name: "RUA DAS FLORES" }),
    way(2, [[0, -50, 12], [0, 0, 1], [0, 50, 13]], { highway: "residential", name: "AVENIDA DOM PEDRO II" }),
  ];
  const r = detectCrossings(els, O, 500)[0];
  check("all-caps OSM names are tidied in the result", [...r.streets].sort(), ["Avenida Dom Pedro II", "Rua das Flores"]);
}
const q = buildQuery(O, 1000);
check("the Overpass query leaves out customer-only roads and yards/rail spurs", [q.includes("private|customers"), q.includes("yard|spur|siding|crossover")], [true, true]);
check("cache was renewed (old results held the raw names)", cacheKey({ lat: -22.36, lng: -46.94 }, 1000).startsWith("v5:"), true);

// =============== item 4: names and titles ===============
check("cleanStreetName: capitals become normal text", [cleanStreetName("RUA DAS FLORES"), cleanStreetName("AVENIDA MARECHAL CASTELO BRANCO"), cleanStreetName("RUA XV DE NOVEMBRO")], ["Rua das Flores", "Avenida Marechal Castelo Branco", "Rua XV de Novembro"]);
check("cleanStreetName: Roman numerals, acronyms and road codes survive", [cleanStreetName("DOM PEDRO II"), cleanStreetName("AVENIDA JK"), cleanStreetName("RODOVIA SP-340")], ["Dom Pedro II", "Avenida JK", "Rodovia SP-340"]);
check("cleanStreetName: apostrophes, titles and stray punctuation", [cleanStreetName("RUA D'ÁVILA"), cleanStreetName("RUA DR. PEDRO LUIZ"), cleanStreetName(" - Rua   X ,")], ["Rua D'Ávila", "Rua Dr. Pedro Luiz", "Rua X"]);
check("cleanStreetName: names already in normal case are left alone", [cleanStreetName("Avenida Brasil"), cleanStreetName("Rua Henrique Coppi"), cleanStreetName("BR-116")], ["Avenida Brasil", "Rua Henrique Coppi", "BR-116"]);
check("unnamed leg is described by its road type",
  [unnamedLegLabel(undefined), unnamedLegLabel(["track"]), unnamedLegLabel(["service"]), unnamedLegLabel(["residential"]), unnamedLegLabel(["primary", "residential"]), unnamedLegLabel(["primary", "service"]), unnamedLegLabel(["tertiary"])],
  ["via sem nome", "estrada de terra", "via de serviço", "rua sem nome", "rua sem nome", "via de serviço", "via sem nome"]);
check("title with one named street says what the other leg is", [crossingTitle({ streets: ["Rua X"], roadClasses: ["service"] }), crossingTitle({ streets: ["Rua X"], roadClasses: ["track"] }), crossingTitle({ streets: ["Rua X"] })], ["Rua X × via de serviço", "Rua X × estrada de terra", "Rua X × via sem nome"]);

// =============== item 3: one frame ===============
const shell = read("src/components/AppShell.tsx");
const nav = read("src/components/BottomNav.tsx");
const sheet = read("src/components/PlaceSheet.tsx");
const css = read("src/styles.css");
check("content, navigation and detail sheet all use the same 448 px frame",
  [shell.includes("mx-auto max-w-md"), /<nav className="[^"]*mx-auto max-w-md/.test(nav), /<SheetContent side="bottom" className="[^"]*mx-auto max-w-md/.test(sheet)], [true, true, true]);
check("on wide screens the frame is outlined and the sides get another tone", [shell.includes("sm:border-x"), /@media \(min-width: 640px\)\s*\{\s*body \{ background: var\(--surface\)/.test(css)], [true, true]);

// =============== item 1: the first screen is never an empty box ===============
const home = read("src/routes/index.tsx");
const map = read("src/components/CrossingMap.tsx");
const chips = read("src/components/CityChips.tsx");
check("home shows a still map of Brazil while there is no position", [home.includes('src="/brazil-map.svg"'), fs.existsSync(path.join(root, "public/brazil-map.svg")), map.includes('gestureHandling: center ? "greedy" : "none"')], [true, true, true]);
check("the map lets the user's marker wait for a real position", map.indexOf("if (!center) return;") > 0 && map.indexOf("if (!center) return;") < map.indexOf("userMarkerRef.current = new"), true);
check("no '0 pontos' / disabled button without a position: 'Como funciona' comes first", [home.includes("{!center ? (\n          <HowItWorks />"), home.indexOf("<HowItWorks />") < home.indexOf("Encruzilhadas próximas")], [true, true]);
check("the card covers the map softly (map still visible) and has city shortcuts in both states",
  [home.includes("bg-background/60 backdrop-blur-[2px]"), (home.match(/<CityChips onPick=/g) ?? []).length], [true, 2]);
const cities = [...chips.matchAll(/^\s+"([^"]+, [A-Z]{2})",$/gm)].map((m) => m[1]);
check("nine unique city shortcuts, each 'Cidade, UF'", [cities.length, new Set(cities).size === cities.length], [9, true]);
check("tapping a city runs the same address search; the search button no longer passes the click event as text",
  [home.includes("const onSearchAddress = async (override?: string)"), home.includes('typeof override === "string"'), home.includes("onClick={() => void onSearchAddress()}")], [true, true, true]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
