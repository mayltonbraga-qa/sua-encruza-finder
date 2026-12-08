// Pure helpers (no DOM, no React) so they can be tested.

/** iPhone / iPad (iPadOS reports a Mac user agent but has a touch screen). */
export function isIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true;
  return /macintosh/i.test(userAgent) && maxTouchPoints > 1;
}
