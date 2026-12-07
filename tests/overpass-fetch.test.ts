import { fetchCrossings } from "../src/lib/overpass.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const O = { lat: -22.36, lng: -46.94 };
const good = {
  elements: [
    { type: "way", id: 1, nodes: [10, 11, 12], geometry: [{ lat: O.lat - 0.0003, lon: O.lng }, { lat: O.lat, lon: O.lng }, { lat: O.lat + 0.0003, lon: O.lng }], tags: { highway: "residential", name: "Rua A" } },
    { type: "way", id: 2, nodes: [11, 13], geometry: [{ lat: O.lat, lon: O.lng }, { lat: O.lat, lon: O.lng + 0.0004 }], tags: { highway: "residential" } },
  ],
};
const realFetch = globalThis.fetch;
const res = (status: number, body?: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

(async () => {
  // 1) first server blocks us (429), second answers: we must move on and succeed
  {
    const calls: { url: string; ua?: string }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, ua: (init.headers as Record<string, string>)["User-Agent"] });
      return calls.length === 1 ? res(429) : res(200, good);
    }) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("falls over to next endpoint and finds the T", [calls.length, r.length, r[0]?.type], [2, 1, "t"]);
    check("server-side calls identify themselves (User-Agent)", calls.every((c) => !!c.ua && c.ua.startsWith("SuaEncruza")), true);
  }
  // 2) every endpoint fails: error must say WHICH and WHY
  {
    globalThis.fetch = (async (url: string) => (url.includes("private.coffee") ? res(406) : res(429))) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("error lists every endpoint and reason",
      [msg.includes("overpass-api.de: HTTP 429"), msg.includes("overpass.private.coffee: HTTP 406"), msg.includes("overpass.kumi.systems: HTTP 429")],
      [true, true, true]);
  }
  // 3) partial answer (200 + runtime remark) is treated as a failure, not as "no crossings"
  {
    let n = 0;
    globalThis.fetch = (async () => (++n < 3 ? res(200, { elements: [], remark: "runtime error: Query timed out" }) : res(200, good))) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("incomplete answers are skipped", [n, r.length], [3, 1]);
  }
  // 4) network exception
  {
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("network errors are reported", msg.includes("fetch failed"), true);
  }
  globalThis.fetch = realFetch;
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
