import fs from "node:fs";
import path from "node:path";
import { cacheKey, getCrossingsCached, peekCrossings, snapCenter, TTL_MS, type CacheStore } from "../src/lib/crossings-cache.ts";
import { haversine, type Crossing } from "../src/lib/crossings.ts";
import { makeTapGuard } from "../src/lib/tap-guard.ts";
import { alreadyShown, narrowShown, samePlace, sameResults, SHOWN_FRESH_MS, type ShownResults } from "../src/lib/map-session.ts";
import { clearLoginReturn, loadDraft, peekLoginReturn, saveDraft, saveLoginReturn } from "../src/lib/login-return.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const here = { lat: -23.5575, lng: -46.66 };
/** A square street grid with one crossing every `spacing` meters. */
function city(spacing: number): Crossing[] {
  const out: Crossing[] = [];
  const n = Math.ceil(6000 / spacing);
  const dLat = spacing / 111195;
  const dLng = dLat / Math.cos((here.lat * Math.PI) / 180);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++)
    out.push({ id: (i + n) * 10000 + j + n + 1, lat: here.lat + i * dLat, lng: here.lng + j * dLng, type: "cruz", degree: 4, streets: [] });
  return out;
}
function setup(all: Crossing[]) {
  const m = new Map<string, { payload: Crossing[]; fetchedAt: number }>();
  const asked: number[] = [];
  const store: CacheStore = { async get(k) { return m.get(k) ?? null; }, async set(k, payload) { m.set(k, { payload, fetchedAt: 0 }); } };
  const fetcher = async (c: { lat: number; lng: number }, r: number, limit: number) => {
    asked.push(r);
    return all.map((x) => ({ ...x, distanceMeters: haversine(c, x) })).filter((x) => x.distanceMeters <= r)
      .sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
  };
  return { m, asked, store, fetcher, now: () => 1000 };
}
const nearest200 = (all: Crossing[], r: number) => all.map((x) => ({ id: x.id, d: haversine(here, x) }))
  .filter((x) => x.d <= r).sort((a, b) => a.d - b.d).slice(0, 200).map((x) => x.id).sort();
const ids = (l: Crossing[]) => l.map((c) => c.id).sort();

(async () => {
  // ---- item 1: 5 km
  {
    const all = city(90);
    const s = setup(all);
    const r = await getCrossingsCached(s, here, 5000);
    check("dense city: 5 km only asks Overpass for 1 km", s.asked, [1220]);
    check("...and still returns exactly the 200 nearest", ids(r.crossings), nearest200(all, 5000));
    await getCrossingsCached(s, here, 1000);
    check("1 km and 5 km share the stored answer", s.asked, [1220]);
  }
  {
    const all = city(250);
    const s = setup(all);
    const r = await getCrossingsCached(s, here, 5000);
    check("medium density stops at 2,5 km", [s.asked, r.crossings.length], [[1220, 2720], 200]);
    check("...with the nearest ones", ids(r.crossings), nearest200(all, 5000));
  }
  {
    const all = city(900);
    const s = setup(all);
    const r = await getCrossingsCached(s, here, 5000);
    check("sparse area goes straight to the full 5 km", s.asked, [1220, 5220]);
    check("...and finds everything there", ids(r.crossings), nearest200(all, 5000));
  }
  {
    const s = setup(city(90));
    await getCrossingsCached(s, here, 500);
    check("500 m asks once for 500 m", s.asked, [720]);
  }
  // ---- v1.10.9: 500 m comes out of the 1 km already stored or on screen
  {
    const all = city(90);
    const s = setup(all);
    const user = { lat: here.lat + 0.0008, lng: here.lng - 0.0009 };
    const wide = await getCrossingsCached(s, user, 1000);
    const near = all.filter((c) => haversine(user, c) <= 500).map((c) => c.id).sort();
    const down = async () => { throw new Error("Overpass indisponível"); };
    const r = await getCrossingsCached({ ...s, fetcher: down }, user, 500);
    check("500 m with the source down: complete, from the stored 1 km", [r.source, ids(r.crossings)], ["cache", near]);
    const old = await getCrossingsCached({ ...s, fetcher: down, now: () => TTL_MS + 5000 }, user, 500);
    check("...an expired 1 km is used and labelled", [old.source, old.crossings.length], ["stale-cache", near.length]);
    const shown: ShownResults = { crossings: wide.crossings, point: user, radius: 5000, at: 1 };
    const n = narrowShown(shown, user, 500);
    check("500 m from the list on screen is complete", [n?.radius, ids(n?.crossings ?? [])], [500, near]);
    check("never from another point, nor to a wider radius", [narrowShown(shown, here, 500), narrowShown({ ...shown, radius: 500 }, user, 1000)], [null, null]);
    const dense = setup(city(40));
    const cut = await getCrossingsCached(dense, here, 1000);
    check("very dense place: a list that ends before 500 m is not used", narrowShown({ ...shown, crossings: cut.crossings, point: here }, here, 500), null);
    let failed = false;
    await getCrossingsCached({ ...dense, fetcher: down }, here, 500).catch(() => { failed = true; });
    check("...and the search asks the source", failed, true);
  }
  // ---- expired copy + hanging source: the copy comes quickly
  {
    const s = setup(city(90));
    await getCrossingsCached(s, here, 1000);
    const r = await getCrossingsCached({ ...s, now: () => TTL_MS + 5000, staleAfterMs: 30, fetcher: () => new Promise<Crossing[]>(() => {}) }, here, 5000);
    check("hanging source: stored answer is served", [r.source, r.crossings.length], ["stale-cache", 200]);
  }
  // ---- item 3: stored results without the network
  {
    const s = setup(city(90));
    check("nothing stored: null", await peekCrossings(s.store, here, 1000), null);
    await getCrossingsCached(s, here, 1000);
    check("5 km is served from the stored 1 km when it is full", (await peekCrossings(s.store, here, 5000))?.length, 200);
    const few = setup(city(900));
    await getCrossingsCached(few, here, 1000);
    check("a stored 1 km with few results does not pretend to be 5 km", await peekCrossings(few.store, here, 5000), null);
    check("the stored key did not change", few.m.has(cacheKey(snapCenter(here), 1000)), true);
  }
  {
    const shown: ShownResults = { crossings: [], point: here, radius: 1000, at: 0 };
    check("same place + radius is not searched again; another radius, place or time is",
      [alreadyShown(shown, { ...here }, 1000, 5), alreadyShown(shown, here, 5000, 5), alreadyShown(shown, { ...here, lat: -23 }, 1000, 5), alreadyShown(shown, here, 1000, SHOWN_FRESH_MS + 1), alreadyShown(null, here, 1000)],
      [true, false, false, false, false]);
    check("old results stay for the same place, never for another city", [samePlace(shown, { lat: here.lat + 0.001, lng: here.lng }), samePlace(shown, { lat: -25.43, lng: -49.27 })], [true, false]);
    const a = city(900);
    check("equal results are recognised", [sameResults(a, a.map((c) => ({ ...c }))), sameResults(a, a.slice(1))], [true, false]);
  }
  // ---- item 4: double tap
  {
    let t = 0;
    const g = makeTapGuard(700, () => t);
    const first = g.start(), during = g.start();
    g.done(); t = 300;
    const justAfter = g.start();
    t = 800;
    check("a double tap removes only one", [first, during, justAfter, g.start()], [true, false, false, true]);
  }
  // ---- item 7: draft and place survive the login
  {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
    const crossing = city(900)[0];
    saveLoginReturn(st, { crossing, center: here }, 0);
    saveDraft(st, { osmNodeId: 7, stars: 4, text: "bom & <b>" }, 0);
    check("the place comes back", peekLoginReturn(st, 10)?.crossing.id, crossing.id);
    check("the draft comes back only for its crossing", [loadDraft(st, 7, 10)?.text, loadDraft(st, 8, 10)], ["bom & <b>", null]);
    saveDraft(st, { osmNodeId: 8, stars: 0, text: "" }, 10);
    check("an empty form elsewhere does not erase it", loadDraft(st, 7, 10)?.stars, 4);
    check("both expire", [peekLoginReturn(st, 4e6), loadDraft(st, 7, 4e6)], [null, null]);
    clearLoginReturn(st);
    check("the return happens once", peekLoginReturn(st, 10), null);
    const blocked = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => { throw new Error("x"); } };
    saveDraft(blocked, { osmNodeId: 7, stars: 4, text: "a" });
    check("blocked storage never breaks the screen", peekLoginReturn(blocked), null);
  }
  // ---- item 11: hover must use a readable pair in both themes
  {
    const css = read("src/styles.css"), button = read("src/components/ui/button.tsx");
    check("buttons do not hover to accent (light text on light grey in the dark theme)", button.includes("hover:bg-accent"), false);
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const dark = css.slice(css.indexOf("@media (prefers-color-scheme: dark) {"));
    const pick = (block: string, name: string) => block.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))![1];
    check("hover pair has 4.5:1 or more in both themes",
      [css, dark].map((b) => ratio(pick(b, "hover"), pick(b, "text")) >= 4.5), [true, true]);
  }
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
