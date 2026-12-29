import { matchQuickCity } from "../src/lib/quick-cities.ts";
import { describeOrigin, loadCenter, parseCenter, saveCenter } from "../src/lib/last-center.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

const st = mem();
check("nothing saved -> null (never a default city)", loadCenter(st), null);
saveCenter(st, { lat: -22.3612, lng: -46.9421 });
check("save then load round-trips", loadCenter(st), { lat: -22.3612, lng: -46.9421 });
saveCenter(st, { lat: -23.18, lng: -46.88 });
check("newest position replaces the old one", loadCenter(st), { lat: -23.18, lng: -46.88 });

check("garbage JSON -> null", parseCenter("{oops"), null);
check("missing fields -> null", parseCenter('{"lat":-22}'), null);
check("out of range -> null", [parseCenter('{"lat":120,"lng":0}'), parseCenter('{"lat":0,"lng":-200}')], [null, null]);
check("non-numbers -> null", [parseCenter('{"lat":"x","lng":1}'), parseCenter('{"lat":true,"lng":1}'), parseCenter("null")], [null, null, null]);
check("numeric strings are accepted", parseCenter('{"lat":"-22.3","lng":"-46.9"}'), { lat: -22.3, lng: -46.9 });

saveCenter(st, { lat: -23.5505, lng: -46.6333, origin: { from: "busca", label: "São Paulo, SP" } });
check("a searched place is remembered by name", loadCenter(st)?.origin, { from: "busca", label: "São Paulo, SP" });
saveCenter(st, { lat: -23.5, lng: -46.6, origin: { from: "gps" } });
check("a GPS position read later is no longer 'where you are'", loadCenter(st)?.origin, { from: "ultima" });
check("an unknown origin is dropped, not the position", parseCenter('{"lat":1,"lng":2,"origin":{"from":"x"}}'), { lat: 1, lng: 2 });
check("the screen says where distances start", [describeOrigin({ from: "gps" }), describeOrigin({ from: "busca", label: "São Paulo, SP" }), describeOrigin(undefined)],
  ["Distâncias a partir da sua localização", "Distâncias a partir de São Paulo, SP (busca)", "Distâncias a partir do ponto marcado no mapa"]);
check("a city typed in any way is the city of the button", ["São Paulo", "sao paulo", " São Paulo - SP ", "São Paulo, SP, Brasil", "SÃO PAULO/SP"].map((t) => matchQuickCity(t)?.lat), Array(5).fill(-23.5505));
check("anything more than the city is another place", ["Avenida Paulista, São Paulo", "São Paulo de Olivença", "Rua Salvador", "Salvador do Sul, RS", "", null].map((t) => matchQuickCity(t)), Array(6).fill(null));
check("Google's name for the state is not the city", [matchQuickCity("São Paulo, Brasil", true), matchQuickCity("São Paulo, SP, Brasil", true)?.city], [null, "São Paulo"]);

const blocked = {
  getItem: () => { throw new Error("SecurityError"); },
  setItem: () => { throw new Error("SecurityError"); },
};
let threw = false;
try { saveCenter(blocked, { lat: 1, lng: 1 }); loadCenter(blocked); } catch { threw = true; }
check("blocked storage (private mode) never throws", [threw, loadCenter(blocked)], [false, null]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
