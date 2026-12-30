import { describeXmlError, fetchCrossings, SEARCH_LIMIT_MS } from "../src/lib/overpass.ts";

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
const res = (status: number, body?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) }) as Response;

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
      [msg.includes("overpass-api.de: HTTP 429"), msg.includes("overpass.private.coffee: HTTP 406")],
      [true, true]);
  }
  // 3) partial answer (200 + runtime remark) is treated as a failure, not as "no crossings"
  {
    let n = 0;
    globalThis.fetch = (async () => (++n < 2 ? res(200, { elements: [], remark: "runtime error: Query timed out" }) : res(200, good))) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("incomplete answers are skipped", [n, r.length], [2, 1]);
  }
  // 4) network exception
  {
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("network errors are reported", msg.includes("fetch failed"), true);
  }
  // 5) XML error page with HTTP 200 (what the screenshot showed): readable reason + next server is tried
  {
    const xml = '<?xml version="1.0" encoding="UTF-8"?><osm><remark> runtime error: Query timed out in "query" at line 3 after 26 seconds. </remark></osm>';
    let n = 0;
    globalThis.fetch = (async () => (++n === 1 ? res(200, xml) : res(200, good))) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("XML error page does not break: next endpoint answers", [n, r.length], [2, 1]);
    globalThis.fetch = (async () => res(200, xml)) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("XML error is explained, not a JSON parse error", [msg.includes("runtime error: Query timed out"), msg.includes("Unexpected token")], [true, false]);
  }
  // 6) the two endpoints are distinct services
  {
    const urls: string[] = [];
    globalThis.fetch = (async (u: string) => { urls.push(u); return res(500); }) as typeof fetch;
    try { await fetchCrossings(O, 500); } catch {}
    check("only the two hosts named in /privacidade", [...new Set(urls.map((u) => new URL(u).hostname))], ["overpass-api.de", "overpass.private.coffee"]);
  }
  // 7) the real private.coffee error page (2026-12-17: broken database, no <remark>):
  // the cause must be shown, not the OSM license text that used to fill the toast
  {
    const page = `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd"><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en"><head><meta http-equiv="content-type" content="text/html; charset=utf-8" lang="en"/><title>OSM3S Response</title></head><body><p>The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.</p><p><strong style="color:#FF0000">Error</strong>: runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base Unix_Socket::7 </p></body></html>`;
    globalThis.fetch = (async () => res(200, page)) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("broken-database page shows the cause, not the license text",
      [msg.includes("open64"), msg.includes("The data included in this document")],
      [true, false]);
    check("error reason stays short enough for the toast", msg.length < 450, true);
  }
  // 8) both servers hang: the search gives up on time, so the app can still try again
  {
    globalThis.fetch = ((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true });
    })) as typeof fetch;
    const t = Date.now();
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    const took = Date.now() - t;
    check("two silent servers end within the limit", [took >= SEARCH_LIMIT_MS - 50, took < SEARCH_LIMIT_MS + 500, msg.split("tempo esgotado").length - 1], [true, true, 2]);
    check("two tries fit in the 13 s the person waits", SEARCH_LIMIT_MS * 2 + 500 < 13000, true);
  }
  check("describeXmlError keeps the <remark> error", describeXmlError('<osm><remark> runtime error: Query timed out in "query" at line 3 after 26 seconds. </remark></osm>').includes("runtime error: Query timed out"), true);
  // A hanging mirror must not prevent a healthy backup from answering.
  {
    let cancelled = false;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      if (!url.includes("overpass-api.de")) return res(200, good);
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          cancelled = true;
          reject(new DOMException("Cancelled", "AbortError"));
        }, { once: true });
      });
    }) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("healthy backup wins and cancels the hanging mirror", [r.length, cancelled], [1, true]);
  }
  // An HTTP 200 without the required elements is not a successful empty search.
  {
    let n = 0;
    globalThis.fetch = (async () => (++n === 1 ? res(200, { status: "unavailable" }) : res(200, good))) as typeof fetch;
    const r = await fetchCrossings(O, 500);
    check("malformed success response falls back to a valid mirror", [n, r.length], [2, 1]);
    globalThis.fetch = (async () => res(200, null)) as typeof fetch;
    let msg = "";
    try { await fetchCrossings(O, 500); } catch (e) { msg = (e as Error).message; }
    check("all invalid responses report failure, never an empty result", msg.includes("resposta inválida"), true);
  }
  globalThis.fetch = realFetch;
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
