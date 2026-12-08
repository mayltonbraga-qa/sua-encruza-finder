/* Sua Encruza — service worker.
 *
 * Deliberately minimal: it only shows a friendly page when the phone is offline.
 * It never caches the app's scripts or data, so an update of the app can never be
 * "stuck" behind an old cached version. Bump VERSION only if this file's cache changes.
 */
const VERSION = "v1";
const CACHE = `sua-encruza-shell-${VERSION}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("sua-encruza-shell-") && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Only page navigations are handled; everything else (scripts, API calls, maps) goes straight to the network.
  if (req.mode !== "navigate") return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
});
