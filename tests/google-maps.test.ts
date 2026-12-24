// Google fills `google.maps` in steps: the object exists before `Map` does. Anyone asking for the
// map in between must wait, otherwise "Map is not a constructor" leaves the map area blank.
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

process.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] = "test-key";
type FakeScript = { src?: string };
const scripts: FakeScript[] = [];
const win: { google?: { maps: { Map?: unknown } }; __initSuaEncruzaMap?: () => void } = {};
Object.assign(globalThis, {
  window: win,
  document: { createElement: (): FakeScript => ({}), head: { appendChild: (s: FakeScript) => scripts.push(s) } },
});
const { loadGoogleMaps } = await import("../src/lib/google-maps.ts");
const settled = async (p: Promise<unknown>) => {
  let done = false;
  p.then(() => { done = true; }, () => {});
  await new Promise((r) => setTimeout(r, 5));
  return done;
};

const first = loadGoogleMaps();
win.google = { maps: {} }; // started, but Map is not there yet
const second = loadGoogleMaps();
check("half-loaded Google Maps is not handed out", [await settled(first), await settled(second)], [false, false]);
check("both requests share one download", scripts.length, 1);

win.google.maps.Map = class {};
win.__initSuaEncruzaMap?.();
check("both get the map when it is ready", [await settled(first), await settled(second)], [true, true]);
check("later requests answer at once, without a new download", [await settled(loadGoogleMaps()), scripts.length], [true, 1]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
