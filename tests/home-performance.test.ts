// Home page speed: what must load early, what must not load at all, and how long the opening lasts.
import fs from "node:fs";
import path from "node:path";
import { mapPreloadScript } from "../src/lib/map-preload.ts";
import { SPLASH_MAX_MS, SPLASH_MIN_MS, splashWait } from "../src/lib/splash.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const URL_ = "https://maps.example/js?key=a&callback=b";
/** Runs the <head> script in a fake page and returns the addresses it preloaded. */
function preloads(saved: Record<string, string> | "blocked", search = ""): string[] {
  const added: Array<{ rel?: string; as?: string; href?: string }> = [];
  const storage = {
    getItem: (k: string) => {
      if (saved === "blocked") throw new Error("storage blocked");
      return saved[k] ?? null;
    },
  };
  const document = { createElement: () => ({}), head: { appendChild: (l: object) => added.push(l) } };
  new Function("localStorage", "location", "document", mapPreloadScript(URL_))(storage, { search }, document);
  return added.map((l) => `${l.rel}|${l.as}|${l.href}`);
}

const early = [`preload|script|${URL_}`];
check("first visit asks nothing from Google", preloads({}), []);
check("GPS refused and no saved place: nothing from Google", preloads({ "se.geoConsent": "denied" }), []);
check("saved place: map starts with the page", preloads({ "se.geoConsent": "denied", "se.lastCenter": '{"lat":1,"lng":2}' }), early);
check("GPS already allowed: map starts with the page", preloads({ "se.geoConsent": "granted" }), early);
check("link with coordinates: map starts with the page", preloads({}, "?lat=-22.3&lng=-46.9"), early);
check("blocked storage never breaks the page", preloads("blocked"), []);
check("no key, no script", mapPreloadScript(null), "");
check("address cannot close the script tag", mapPreloadScript("https://x/</script>").includes("</script>"), false);

check("opening counts from the page load", splashWait(SPLASH_MIN_MS, 200), 400);
check("slow start: the opening adds no extra wait", splashWait(SPLASH_MIN_MS, 1900), 0);
check("maximum also counts from the page load", splashWait(SPLASH_MAX_MS, 1900), 600);

// The Brazil drawing is on every first visit: keep it small and in both themes.
const svg = fs.readFileSync(path.resolve(import.meta.dirname, "../public/brazil-map.svg"), "utf8");
check("Brazil drawing under 8 KB, light and dark", [svg.length < 8192, svg.includes("prefers-color-scheme:dark")], [true, true]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
