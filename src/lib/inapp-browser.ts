import { isIosDevice } from "./pwa-utils";

// Instagram, Facebook, TikTok... open links in their own small browser. In it the location
// permission is often never shown, so the GPS hangs. We detect it to explain what to do.

export type InAppName = "Instagram" | "Messenger" | "Facebook" | "TikTok" | "Snapchat" | "LinkedIn" | "Line";

// Order matters: Messenger's user agent also contains the Facebook markers.
const PATTERNS: Array<[InAppName, RegExp]> = [
  ["Instagram", /Instagram/i],
  ["Messenger", /Messenger|FB_IAB\/MESSENGER/i],
  ["Facebook", /FBAN|FBAV|FB_IAB|FBIOS/i],
  ["TikTok", /TikTok|musical_ly|BytedanceWebview|ByteLocale/i],
  ["Snapchat", /Snapchat/i],
  ["LinkedIn", /LinkedInApp/i],
  ["Line", /\bLine\//i],
];

export function detectInAppBrowser(userAgent: string): InAppName | null {
  for (const [name, re] of PATTERNS) if (re.test(userAgent)) return name;
  return null;
}

/** How to reopen the link in the phone's real browser. */
export function openInBrowserSteps(userAgent: string, maxTouchPoints = 0): string {
  return isIosDevice(userAgent, maxTouchPoints)
    ? "Toque nos três pontinhos (···) e escolha “Abrir no Safari” (ou “Abrir no navegador”)."
    : "Toque nos três pontinhos (⋮) e escolha “Abrir no Chrome” (ou “Abrir no navegador”).";
}
