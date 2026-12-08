import { loadCenter, parseCenter, saveCenter } from "../src/lib/last-center.ts";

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

const blocked = {
  getItem: () => { throw new Error("SecurityError"); },
  setItem: () => { throw new Error("SecurityError"); },
};
let threw = false;
try { saveCenter(blocked, { lat: 1, lng: 1 }); loadCenter(blocked); } catch { threw = true; }
check("blocked storage (private mode) never throws", [threw, loadCenter(blocked)], [false, null]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
