import fs from "node:fs";
import path from "node:path";
import { askGoogleGeocoder, geocodeAddress } from "../src/lib/google-geocode.ts";
import { QUICK_CITIES } from "../src/lib/quick-cities.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const env = { LOVABLE_API_KEY: "lovable-secret", GOOGLE_MAPS_API_KEY: "google-secret" };
const QUERY = "Rua Secreta 10, São Paulo";
/** Runs one address search against a fake provider and collects what would go to the server log. */
async function run(answer: () => Response | Promise<Response>, e: Record<string, string | undefined> = env, q = QUERY) {
  const logs: string[] = [];
  let calls = 0;
  const r = await geocodeAddress(q, { env: e, fetch: async () => { calls++; return answer(); }, log: (m) => logs.push(m) });
  return { r, log: logs.join("\n"), lines: logs.length, calls };
}
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

const paulista = {
  status: "OK",
  results: [{
    formatted_address: "Av. Paulista, São Paulo - SP, Brasil",
    geometry: { location: { lat: -23.5631, lng: -46.6544 } },
    address_components: [
      { long_name: "São Paulo", short_name: "São Paulo", types: ["administrative_area_level_2"] },
      { long_name: "São Paulo", short_name: "SP", types: ["administrative_area_level_1"] },
      { long_name: "Brasil", short_name: "BR", types: ["country"] },
    ],
  }],
};
const found = await run(json(paulista));
check("known address: position, name and city", found.r, {
  status: "ok", lat: -23.5631, lng: -46.6544, formatted: "Av. Paulista, São Paulo - SP, Brasil",
  municipality: { city: "São Paulo", state: "SP", country: "BR" },
});
check("success writes nothing to the log", found.lines, 0);

const none = await run(json({ status: "ZERO_RESULTS", results: [] }));
check("ZERO_RESULTS is 'not found', not a failure", [none.r.status, none.r.lat, none.lines], ["not_found", null, 0]);
const blank = await run(json(paulista), env, "   ");
check("blank text never reaches the provider", [blank.r.status, blank.calls], ["not_found", 0]);

const consent = await run(json({ error: { code: "metered_consent_required", message: "Usage terms not accepted" } }, 403));
check("gateway refusal is 'unavailable'", [consent.r.status, consent.r.lat], ["unavailable", null]);
check("the log has the HTTP status, the code and the message",
  ["HTTP 403", "metered_consent_required", "Usage terms not accepted"].map((s) => consent.log.includes(s)), [true, true, true]);
const html = await run(() => new Response("<h1>Bad gateway</h1>", { status: 502 }));
check("a failure that is not JSON is still logged", [html.r.status, html.log.includes("HTTP 502"), html.log.includes("Bad gateway")], ["unavailable", true, true]);

for (const status of ["REQUEST_DENIED", "OVER_QUERY_LIMIT", "OVER_DAILY_LIMIT", "UNKNOWN_ERROR"]) {
  const g = await run(json({ status, error_message: "provider says no", results: [] }));
  check(`Google ${status} inside HTTP 200 is 'unavailable' and logged`, [g.r.status, g.log.includes(status), g.log.includes("provider says no")], ["unavailable", true, true]);
}
const odd = await run(json({ hello: 1 }));
check("an answer without status is 'unavailable'", odd.r.status, "unavailable");
const notJson = await run(() => new Response("oops", { status: 200 }));
check("HTTP 200 that is not JSON is 'unavailable'", [notJson.r.status, notJson.lines], ["unavailable", 1]);
const down = await run(() => { throw new Error("socket closed"); });
check("network failure is 'unavailable' and logged", [down.r.status, down.log.includes("socket closed")], ["unavailable", true]);

const noKey = await run(json(paulista), { LOVABLE_API_KEY: "lovable-secret" });
check("missing key: unavailable, no call, log names the variable",
  [noKey.r.status, noKey.calls, noKey.log.includes("GOOGLE_MAPS_API_KEY"), noKey.log.includes("LOVABLE_API_KEY")], ["unavailable", 0, true, false]);

const leak = await run(json({ status: "REQUEST_DENIED", error_message: `key google-secret / Bearer lovable-secret / AIza${"x".repeat(35)} / ${QUERY} / ${encodeURIComponent(QUERY)}` }));
check("neither keys nor the searched address reach the log",
  ["google-secret", "lovable-secret", "AIza", "Secreta"].map((s) => leak.log.includes(s)), [false, false, false, false]);
const long = await run(() => new Response("x".repeat(5000), { status: 500 }));
check("log line has a size limit", long.log.length < 500, true);
const rev = await askGoogleGeocoder({ latlng: "-23.5,-46.6" }, { env, fetch: async () => new Response("no", { status: 429 }), log: () => {} });
check("reverse lookups share the same failure handling", rev.ok, false);

// =============== city buttons ===============
check("nine unique cities", [QUICK_CITIES.length, new Set(QUICK_CITIES.map((c) => `${c.city}, ${c.state}`)).size], [9, 9]);
check("every city has a position inside Brazil", QUICK_CITIES.filter((c) => !(c.lat > -34 && c.lat < 5.3 && c.lng > -74 && c.lng < -34.7)), []);

const home = read("src/routes/index.tsx");
check("city buttons do not use the geocoder", (home.match(/<CityChips onPick=\{goToCity\}/g) ?? []).length, 2);
check("the two problems have different messages", [home.includes('"Endereço não encontrado"'), home.includes('"Busca indisponível, tente de novo"')], [true, true]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
