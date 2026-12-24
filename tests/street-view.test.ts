import fs from "node:fs";
import path from "node:path";
import { streetViewEmbedUrl } from "../src/lib/street-view.ts";

const root = path.resolve(import.meta.dirname, "..");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(
    ok ? "PASS" : "FAIL",
    name,
    ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`,
  );
};

const place = { lat: -23.5, lng: -46.6 };
const known = new URL(streetViewEmbedUrl("K", place, { pano: "a-b_c", heading: 270 }));
check(
  "free embedded page",
  known.origin + known.pathname,
  "https://www.google.com/maps/embed/v1/streetview",
);
check(
  "known photo: that photo, facing the crossing",
  ["pano", "heading", "location"].map((p) => known.searchParams.get(p)),
  ["a-b_c", "270", null],
);
const nearest = new URL(streetViewEmbedUrl("K", place));
check(
  "unknown photo: the nearest one to the crossing",
  ["pano", "heading", "location"].map((p) => nearest.searchParams.get(p)),
  [null, "0", "-23.5,-46.6"],
);

const files = (fs.readdirSync(path.join(root, "src"), { recursive: true }) as string[]).filter(
  (f) => /\.tsx?$/.test(f),
);
check(
  "the paid panorama is not used anywhere",
  files.filter((f) =>
    /new [\w.]*StreetViewPanorama\(|getStreetView\(/.test(
      fs.readFileSync(path.join(root, "src", f), "utf8"),
    ),
  ),
  [],
);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
