import { googleMapsUrl } from "./google-maps";

/**
 * Small script for the page <head>. It runs before the app and starts downloading Google Maps only
 * when the first screen will show a real place (saved position, GPS already allowed, or a link with
 * coordinates). A first visit has no place yet, so nothing is asked from Google.
 */
export function mapPreloadScript(url: string | null = googleMapsUrl()): string {
  if (!url) return "";
  return `(function(){try{var s=localStorage;if(!s.getItem("se.lastCenter")&&s.getItem("se.geoConsent")!=="granted"&&!/[?&]lat=/.test(location.search))return}catch(e){return}var l=document.createElement("link");l.rel="preload";l.as="script";l.href=${JSON.stringify(url).replace(/</g, "\\u003c")};document.head.appendChild(l)})()`;
}
