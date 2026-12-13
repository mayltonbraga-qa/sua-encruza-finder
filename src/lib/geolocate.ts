// Asking the device for its position, with a hard time limit.
//
// Why the limit matters: the browser's own `timeout` only starts counting AFTER the user
// answers the permission question. Inside in-app browsers (Instagram, Facebook, TikTok...)
// that question is often never shown or never answered, so the browser neither succeeds nor
// fails: it just hangs. The old code then waited for 4 attempts (up to 70 s) with no way out.
// Here a separate timer ends the wait no matter what the browser does.
//
// Pure (no React, no `window`): the geolocation object and the timers are passed in, so the
// behavior can be tested without a browser.

export interface GeoAttempt {
  opts: PositionOptions;
  label: string;
}

/** Escalating attempts. Their timeouts add up to 20 s. */
export const GEO_ATTEMPTS: GeoAttempt[] = [
  { opts: { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }, label: "alta precisão" },
  { opts: { enableHighAccuracy: false, timeout: 6000, maximumAge: 60_000 }, label: "precisão padrão" },
  { opts: { enableHighAccuracy: false, timeout: 8000, maximumAge: 1_800_000 }, label: "última posição conhecida" },
];

/** Hard ceiling for the whole thing, even if the browser never answers. */
export const GEO_TOTAL_MS = 22_000;

export type GeoFailure = "timeout" | "unavailable";
export type GeoProblem = GeoFailure | "denied" | "unsupported" | "insecure";

export interface RequestPositionDeps {
  geolocation: { getCurrentPosition: Geolocation["getCurrentPosition"] };
  onSuccess: (position: GeolocationPosition, attemptIndex: number) => void;
  onDenied: () => void;
  onFail: (reason: GeoFailure) => void;
  onAttempt?: (index: number, total: number, label: string) => void;
  attempts?: GeoAttempt[];
  totalMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/** Starts the request. Exactly ONE of onSuccess / onDenied / onFail is ever called. Returns a cancel function. */
export function requestPosition(deps: RequestPositionDeps): () => void {
  const attempts = deps.attempts ?? GEO_ATTEMPTS;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let done = false;
  let watchdog: unknown;

  const finish = () => {
    done = true;
    clearTimer(watchdog);
  };

  const tryNext = (i: number) => {
    if (done) return;
    deps.onAttempt?.(i, attempts.length, attempts[i].label);
    try {
      deps.geolocation.getCurrentPosition(
        (p) => {
          if (done) return;
          finish();
          deps.onSuccess(p, i);
        },
        (err) => {
          if (done) return;
          if (err.code === 1 /* PERMISSION_DENIED */) {
            finish();
            deps.onDenied();
            return;
          }
          if (i + 1 < attempts.length) {
            tryNext(i + 1);
            return;
          }
          finish();
          deps.onFail(err.code === 3 /* TIMEOUT */ ? "timeout" : "unavailable");
        },
        attempts[i].opts,
      );
    } catch {
      if (done) return;
      finish();
      deps.onFail("unavailable");
    }
  };

  watchdog = setTimer(() => {
    if (done) return;
    finish();
    deps.onFail("timeout");
  }, deps.totalMs ?? GEO_TOTAL_MS);

  tryNext(0);
  return () => {
    if (!done) finish();
  };
}

/** Text for the permanent message shown in place of the map when there is no position. */
export function describeGeoProblem(
  problem: GeoProblem,
  inAppBrowserName: string | null,
): { title: string; body: string; canRetry: boolean } {
  const type = "Digite sua cidade ou bairro na busca acima";
  switch (problem) {
    case "denied":
      return {
        title: "Localização não permitida",
        body: `${type}, ou libere a localização nas configurações do navegador e tente de novo.`,
        canRetry: false,
      };
    case "unsupported":
      return { title: "Este navegador não tem localização", body: `${type}.`, canRetry: false };
    case "insecure":
      return { title: "Localização indisponível nesta conexão", body: `${type}.`, canRetry: false };
    default:
      return inAppBrowserName
        ? {
            title: "Não conseguimos sua localização",
            body: `O navegador do ${inAppBrowserName} não respondeu ao pedido de localização. Abra o app no Chrome ou no Safari (veja o aviso acima), ou ${type.toLowerCase()}.`,
            canRetry: true,
          }
        : {
            title: "Não conseguimos sua localização",
            body: `O aparelho não respondeu a tempo. ${type}, ou tente de novo.`,
            canRetry: true,
          };
  }
}
