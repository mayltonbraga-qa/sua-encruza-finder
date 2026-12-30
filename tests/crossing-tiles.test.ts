import fs from "node:fs";
import path from "node:path";
import coverage from "../src/lib/crossing-coverage.json";
import { crossingsFromCopy, crossingTilesFor, readCrossingTile, type CrossingFile } from "../src/lib/crossing-tiles.ts";
import { crossingTitle } from "../src/lib/crossings.ts";

const FOLDER = path.resolve(import.meta.dirname, "../public/crossings");
const read = (name: string) => JSON.parse(fs.readFileSync(path.join(FOLDER, `${name}.json`), "utf8")) as CrossingFile;
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// format
const sample = readCrossingTile("-467_-236", {
  n: ["Rua A", "Rua B", "Rua C"],
  k: ["track"],
  c: [[100, 5000, 2500, 4, 2, [0, 1], -1], [5, 0, 0, 3, 0, [0], 0], [1, 0, 0, 5, 1, [], 2]],
});
check("ids add up", sample.map((c) => c.id), [100, 105, 106]);
check("position from the corner", [sample[0].lat.toFixed(5), sample[0].lng.toFixed(5)], ["-23.57500", "-46.65000"]);
check("type and traffic", sample.map((c) => [c.type, c.traffic, c.isolated]), [["cruz", "alta", false], ["t", "baixa", true], ["multipla", "media", false]]);
check("titles", sample.map(crossingTitle), ["Rua A × Rua B", "Rua A × estrada de terra", "Cruzamento sem nome · perto de Rua C"]);
check("squares around a corner", crossingTilesFor({ lat: -23.5001, lng: -46.6001 }, 500).sort(), ["-466_-235", "-466_-236", "-467_-235", "-467_-236"]);

// the list of ready squares is the folder
check("coverage lists exactly the files", [...coverage.files].sort(), fs.readdirSync(FOLDER).map((f) => f.replace(".json", "")).sort());
check("no square is both ready and empty", coverage.empty.filter((e) => coverage.files.includes(e)), []);

(async () => {
  const asked: string[] = [];
  const load = async (name: string) => {
    asked.push(name);
    return coverage.empty.includes(name) ? [] : readCrossingTile(name, read(name));
  };
  const at = (lat: number, lng: number, radius: number) => crossingsFromCopy({ lat, lng }, radius, load);

  const paulista = await at(-23.5614, -46.6559, 500);
  check("Paulista 500 m: found, sorted, inside the radius", [
    (paulista?.length ?? 0) > 20,
    paulista?.every((c, i, all) => c.distanceMeters! <= 500 && (i === 0 || all[i - 1].distanceMeters! <= c.distanceMeters!)),
    paulista?.some((c) => c.streets.includes("Avenida Paulista")),
  ], [true, true, true]);
  asked.length = 0;
  const wide = await at(-23.5614, -46.6559, 5000);
  check("5 km in a city reads only what 1 km needs", [wide?.length, asked.length <= 4], [200, true]);
  check("beach city at 5 km: the open sea does not count as missing", (await at(-22.9711, -43.1822, 5000))?.length, 200);
  check("region without a copy: ask the server", [await at(-21.2, -49.95, 500), await at(38.72, -9.14, 1000)], [null, null]);
  check("a failed file is an error, not an empty region",
    await crossingsFromCopy({ lat: -23.5614, lng: -46.6559 }, 500, async () => { throw new Error("HTTP 500"); }).catch((e: Error) => e.message), "HTTP 500");

  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
