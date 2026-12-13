import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const home = read("src/routes/index.tsx");

// ---- the location request goes through the time-limited helper
check("home asks for the position through requestPosition (hard limit)", [home.includes("requestPosition({"), home.includes("GEO_ATTEMPTS[i].label")], [true, true]);
check("the old 4-attempt / 30 s loop is gone", [home.includes("timeout: 30000"), home.includes("const attempts: Array<{ opts: PositionOptions"), home.includes("tryNext(")], [false, false, false]);
check("a new request cancels a running one", home.includes("cancelLocate.current?.(); // never two requests at once"), true);

// ---- every way out of the wait is wired
check("failure, denial and timeout all leave a permanent reason", [home.includes('setGeoProblem("denied")'), home.includes("setGeoProblem(reason)"), home.includes('setGeoProblem("unsupported")'), home.includes('setGeoProblem("insecure")')], [true, true, true, true]);
check("a success clears the problem", /onSuccess: \(p, i\) => \{[\s\S]*?setGeoProblem\(null\)/.test(home), true);
check("no IP lookup fallback (privacy)", [home.includes("ipapi"), home.includes("ipinfo")], [false, false]);

// ---- the permission prompt no longer covers the screen while waiting or after giving up
check("prompt hidden while locating and after giving up", home.includes('geoConsent === "pending" && !fromUrl && !locating && !geoGaveUp'), true);
check("'Digitar o endereço' is offered while waiting and after a failure (focuses the search box)",
  [(home.match(/Digitar o endereço/g) ?? []).length >= 2, home.includes("typeInstead"), home.includes('document.getElementById("address-search")?.focus()')], [true, true, true]);
check("typing instead stops the GPS request and dismisses its toast", /const typeInstead = useCallback\(\(\) => \{[\s\S]*?cancelLocate\.current\?\.\(\);[\s\S]*?toast\.dismiss\(locateToast\.current\)/.test(home), true);
check("'Agora não' also stops a running request", /const skipGeo = useCallback\(\(\) => \{\s*cancelLocate\.current\?\.\(\);/.test(home), true);
check("permanent message comes from describeGeoProblem", [home.includes("describeGeoProblem(geoProblem, inApp)"), home.includes("{geoMessage.title}"), home.includes("{geoMessage.body}")], [true, true, true]);
check("retry button only when it can help", home.includes("{geoMessage.canRetry && ("), true);

// ---- in-app browser notice
check("notice is on the home page, before the map", [home.includes("<InAppBrowserBanner />"), home.indexOf("<InAppBrowserBanner />") < home.indexOf("Map area")], [true, true]);
const banner = read("src/components/InAppBrowserBanner.tsx");
check("notice: detects, can be dismissed for the session, can copy the link, falls back to showing it",
  [banner.includes("detectInAppBrowser("), banner.includes("sessionStorage"), banner.includes("navigator.clipboard.writeText"), banner.includes("readOnly")], [true, true, true, true]);

// ---- carried over from v0.10.1 and merged into the new package
check("home has exactly one h1", (home.match(/<h1\b/g) ?? []).length, 1);
check("new share title/description kept AND image added", [home.includes("Tecnologia com muito axé"), home.includes('property: "og:image", content: SHARE_IMAGE'), home.includes("summary_large_image")], [true, true, true]);

// ---- the design changes the user made in Lovable survived
const sheet = read("src/components/PlaceSheet.tsx");
check("design: top action buttons, collapsible sections and route tracking are intact",
  [sheet.includes('aria-label="Ações da encruzilhada"'), sheet.includes("<details"), sheet.includes("project.crossing_route_opened")], [true, true, true]);
check("PlaceSheet kept the readable movement colors", sheet.includes('baixa: "text-success-fg"'), true);
const envEntries = read(".env.example").split("\n").filter((line) => line && !line.startsWith("#"));
check("environment template names settings without storing their values", envEntries.every((line) => line.endsWith("=")), true);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
