// When to hide the opening screen: not before 0.6 s (so it does not flash), not after 2.5 s
// (so a slow GPS never keeps the user staring at it). In between, it ends as soon as the map
// has a position, or right away when we are not going to wait for the GPS.

export const SPLASH_MIN_MS = 600;
export const SPLASH_MAX_MS = 2500;

/** The opening screen is painted before the app starts: count from the page load, not from hydration. */
export function splashWait(limitMs: number, sincePageLoadMs: number): number {
  return Math.max(0, limitMs - sincePageLoadMs);
}

export function splashDone(s: {
  minElapsed: boolean;
  maxElapsed: boolean;
  hasCenter: boolean;
  geoConsent: "pending" | "granted" | "denied";
}): boolean {
  if (s.maxElapsed) return true;
  if (!s.minElapsed) return false;
  // Waiting for the GPS only makes sense when the user already allowed it.
  return s.hasCenter || s.geoConsent !== "granted";
}
