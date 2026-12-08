import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { isIosDevice } from "../src/lib/pwa-utils.ts";

const root = path.resolve(import.meta.dirname, "..");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
const pngSize = (f: string) => {
  const b = fs.readFileSync(f);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

// ---------- manifest ----------
const m = JSON.parse(fs.readFileSync(path.join(root, "public/manifest.webmanifest"), "utf8"));
check("manifest: installable basics", [m.name, m.display, m.start_url, m.scope, m.lang], ["Sua Encruza", "standalone", "/", "/", "pt-BR"]);
check("manifest: short_name fits under launcher icon (<=12)", m.short_name.length <= 12, true);
check("manifest: icon files exist with the declared size",
  m.icons.map((i: any) => [fs.existsSync(path.join(root, "public", i.src)) && pngSize(path.join(root, "public", i.src)) === i.sizes.replace("x", "x"), i.purpose]),
  [[true, "any"], [true, "any"], [true, "maskable"]]);
check("manifest: has 192, 512 and a maskable icon",
  [m.icons.some((i: any) => i.sizes === "192x192" && i.purpose === "any"), m.icons.some((i: any) => i.sizes === "512x512" && i.purpose === "any"), m.icons.some((i: any) => i.purpose === "maskable")],
  [true, true, true]);
check("manifest: shortcuts point to existing screens",
  m.shortcuts.every((s: any) => fs.existsSync(path.join(root, "src/routes", s.url.slice(1) + ".tsx"))), true);
check("apple-touch-icon is 180x180", pngSize(path.join(root, "public/icons/apple-touch-icon.png")), "180x180");

// ---------- offline page ----------
const offline = fs.readFileSync(path.join(root, "public/offline.html"), "utf8");
check("offline page is self-contained (no external files)", /(src|href)=["']https?:/i.test(offline), false);

// ---------- service worker, run in a sandbox with fake browser APIs ----------
type Listener = (e: any) => void;
function loadSW(opts: { networkDown: boolean; existingCaches?: string[] }) {
  const listeners: Record<string, Listener> = {};
  const store = new Map<string, Set<string>>();
  (opts.existingCaches ?? []).forEach((k) => store.set(k, new Set()));
  const log: string[] = [];
  const caches = {
    open: async (name: string) => ({
      addAll: async (urls: string[]) => { store.set(name, new Set(urls)); log.push(`cache ${name} <- ${urls.join(",")}`); },
    }),
    keys: async () => [...store.keys()],
    delete: async (k: string) => { store.delete(k); log.push(`deleted ${k}`); return true; },
    match: async (url: string) => (url === "/offline.html" ? "OFFLINE_PAGE" : undefined),
  };
  const self = {
    addEventListener: (t: string, fn: Listener) => { listeners[t] = fn; },
    skipWaiting: () => { log.push("skipWaiting"); return Promise.resolve(); },
    clients: { claim: () => { log.push("claim"); return Promise.resolve(); } },
  };
  const fetchFn = (req: any) => (opts.networkDown ? Promise.reject(new TypeError("offline")) : Promise.resolve(`NETWORK:${req.url}`));
  vm.runInNewContext(fs.readFileSync(path.join(root, "public/sw.js"), "utf8"), { self, caches, fetch: fetchFn, Promise, Set, console });
  const fire = async (type: string, extra: any = {}) => {
    let waited: Promise<unknown> | undefined, responded: Promise<unknown> | undefined;
    listeners[type]({ ...extra, waitUntil: (p: Promise<unknown>) => (waited = p), respondWith: (p: Promise<unknown>) => (responded = p) });
    await waited;
    return { responded: responded ? await responded : undefined, wasHandled: !!responded };
  };
  return { fire, log, store };
}
(async () => {
  {
    const sw = loadSW({ networkDown: false });
    await sw.fire("install");
    check("sw install: stores only the offline page and activates at once", [[...(sw.store.get("sua-encruza-shell-v1") ?? [])], sw.log.includes("skipWaiting")], [["/offline.html"], true]);
  }
  {
    const sw = loadSW({ networkDown: false, existingCaches: ["sua-encruza-shell-v0", "other-app-cache", "sua-encruza-shell-v1"] });
    await sw.fire("activate");
    check("sw activate: removes only OLD Sua Encruza caches", [...sw.store.keys()].sort(), ["other-app-cache", "sua-encruza-shell-v1"]);
  }
  {
    const sw = loadSW({ networkDown: false });
    const nav = await sw.fire("fetch", { request: { mode: "navigate", url: "/perfil" } });
    check("sw: online navigation goes to the network untouched", nav.responded, "NETWORK:/perfil");
  }
  {
    const sw = loadSW({ networkDown: true });
    const nav = await sw.fire("fetch", { request: { mode: "navigate", url: "/" } });
    check("sw: offline navigation shows the offline page", nav.responded, "OFFLINE_PAGE");
  }
  {
    const sw = loadSW({ networkDown: true });
    const assets = await Promise.all(["/assets/app.js", "/_serverFn/abc", "https://maps.googleapis.com/x"].map((url) => sw.fire("fetch", { request: { mode: "cors", url } })));
    check("sw: scripts, API and map requests are never intercepted", assets.map((a) => a.wasHandled), [false, false, false]);
  }

  // ---------- iOS detection ----------
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
  const ipadDesktop = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile";
  check("isIosDevice", [isIosDevice(iphone), isIosDevice(ipadDesktop, 5), isIosDevice(ipadDesktop, 0), isIosDevice(android, 5)], [true, true, false, false]);

  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
