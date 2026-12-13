import { GEO_ATTEMPTS, GEO_TOTAL_MS, describeGeoProblem, requestPosition, type GeoFailure } from "../src/lib/geolocate.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---- a fake clock and a fake geolocation so no real time passes
function harness(mode: "never-answers" | "timeouts" | "denied" | "unavailable" | "ok-on-2" | "throws" | "ok-and-late-error") {
  const timers: Array<{ at: number; fn: () => void; id: number }> = [];
  let now = 0, nextId = 1;
  const events: string[] = [];
  let calls = 0;
  const geolocation = {
    getCurrentPosition: (ok: PositionCallback, err: PositionErrorCallback, _o?: PositionOptions) => {
      calls++;
      const e = (code: number) => ({ code, message: "", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) as GeolocationPositionError;
      const later = (ms: number, fn: () => void) => timers.push({ at: now + ms, fn, id: nextId++ });
      if (mode === "never-answers") return; // the in-app browser case: no success, no error, ever
      if (mode === "throws") throw new Error("boom");
      if (mode === "timeouts") later(6000, () => err(e(3)));
      if (mode === "unavailable") later(100, () => err(e(2)));
      if (mode === "denied") later(100, () => err(e(1)));
      if (mode === "ok-on-2") calls === 2 ? later(500, () => ok({ coords: { latitude: -22.36, longitude: -46.94, accuracy: 30 } } as GeolocationPosition)) : later(6000, () => err(e(3)));
      if (mode === "ok-and-late-error") { later(100, () => ok({ coords: { latitude: 1, longitude: 2, accuracy: 5 } } as GeolocationPosition)); later(200, () => err(e(3))); }
    },
  };
  const cancel = requestPosition({
    geolocation,
    onAttempt: (i, n) => events.push(`attempt ${i + 1}/${n}`),
    onSuccess: (_p, i) => events.push(`success@${i + 1}`),
    onDenied: () => events.push("denied"),
    onFail: (r: GeoFailure) => events.push(`fail:${r}`),
    setTimer: (fn, ms) => { const id = nextId++; timers.push({ at: now + ms, fn, id }); return id; },
    clearTimer: (h) => { const i = timers.findIndex((t) => t.id === h); if (i >= 0) timers.splice(i, 1); },
  });
  const advance = (ms: number) => {
    const target = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > target) break;
      timers.shift(); now = next.at; next.fn();
    }
    now = target;
  };
  return { events, advance, cancel, pending: () => timers.length };
}

check("attempts add up to 20 s and the hard limit is just above", [GEO_ATTEMPTS.reduce((s, a) => s + (a.opts.timeout ?? 0), 0), GEO_TOTAL_MS], [20000, 22000]);

{ // THE Instagram case: the browser never answers at all
  const h = harness("never-answers");
  h.advance(21_000);
  check("never answers: still waiting at 21 s", h.events, ["attempt 1/3"]);
  h.advance(2_000);
  check("never answers: gives up by 23 s with 'timeout' (old code: waited forever)", h.events, ["attempt 1/3", "fail:timeout"]);
  check("no timers left behind", h.pending(), 0);
}
{ const h = harness("timeouts"); h.advance(30_000);
  check("every attempt times out: tries all 3, then fails once", h.events, ["attempt 1/3", "attempt 2/3", "attempt 3/3", "fail:timeout"]); }
{ const h = harness("unavailable"); h.advance(30_000);
  check("position unavailable: tries all, fails as 'unavailable'", h.events.at(-1), "fail:unavailable"); }
{ const h = harness("denied"); h.advance(30_000);
  check("denied: stops at once, no more attempts", h.events, ["attempt 1/3", "denied"]); }
{ const h = harness("ok-on-2"); h.advance(30_000);
  check("success on the 2nd attempt: reported once, nothing after", h.events, ["attempt 1/3", "attempt 2/3", "success@2"]);
  check("watchdog is cleared after success", h.pending(), 0); }
{ const h = harness("ok-and-late-error"); h.advance(30_000);
  check("a late error after success is ignored (exactly one outcome)", h.events, ["attempt 1/3", "success@1"]); }
{ const h = harness("throws"); h.advance(1000);
  check("geolocation throwing is handled as 'unavailable'", h.events, ["attempt 1/3", "fail:unavailable"]); }
{ const h = harness("never-answers"); h.cancel(); h.advance(60_000);
  check("cancel: no outcome is ever reported", h.events, ["attempt 1/3"]); }

// ---- the permanent message
const inApp = describeGeoProblem("timeout", "Instagram");
check("in-app browser: says which one and points to the Chrome/Safari notice", [inApp.title, inApp.body.includes("Instagram"), inApp.body.includes("Chrome"), inApp.canRetry], ["Não conseguimos sua localização", true, true, true]);
check("normal browser timeout: retry offered, no mention of other apps", [describeGeoProblem("timeout", null).canRetry, describeGeoProblem("timeout", null).body.includes("Instagram")], [true, false]);
check("denied: explains how to continue, no useless retry", [describeGeoProblem("denied", null).title, describeGeoProblem("denied", null).canRetry], ["Localização não permitida", false]);
check("every problem tells the user to type the city", (["timeout", "unavailable", "denied", "unsupported", "insecure"] as const).every((p) => /Digite sua cidade/i.test(describeGeoProblem(p, null).body)), true);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
