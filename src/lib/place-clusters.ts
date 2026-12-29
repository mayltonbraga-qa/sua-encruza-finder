import type { PowerPlace } from "./places";

// Groups the places whose pins would cover each other on the map. Pure TypeScript, no DOM.

/** Pins closer than this on the screen become one circle, in pixels. */
const NEAR_PX = 40;
/** From this zoom on every place has its own pin: two of them can be in the same spot. */
export const SPLIT_ZOOM = 17;

export interface PlaceGroup {
  places: PowerPlace[];
  lat: number;
  lng: number;
}

type LatLng = { lat: number; lng: number };

/** Position on the flat world map of Google Maps (256 px wide at zoom 0). */
function project(p: LatLng, zoom: number): { x: number; y: number } {
  const scale = 256 * 2 ** zoom;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return { x: (p.lng / 360 + 0.5) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

/** In the order given (nearest first). The selected place always keeps its own pin. */
export function groupPlaces(places: PowerPlace[], zoom: number, selectedId?: number | null): PlaceGroup[] {
  const groups: Array<{ x: number; y: number; places: PowerPlace[]; open: boolean }> = [];
  for (const p of places) {
    const { x, y } = project(p, zoom);
    const open = zoom < SPLIT_ZOOM && p.id !== selectedId;
    const near = open ? groups.find((g) => g.open && Math.hypot(g.x - x, g.y - y) < NEAR_PX) : undefined;
    if (near) near.places.push(p);
    else groups.push({ x, y, places: [p], open });
  }
  // At the position of its nearest place, which keeps the circles as far apart as they were found.
  return groups.map(({ places: members }) => ({ places: members, lat: members[0].lat, lng: members[0].lng }));
}

/** Where to look, and how close, to see the places of a group apart. */
export function openGroup(group: PlaceGroup, zoom: number, size: { width: number; height: number }): LatLng & { zoom: number } {
  const lats = group.places.map((p) => p.lat);
  const lngs = group.places.map((p) => p.lng);
  const a = { lat: Math.max(...lats), lng: Math.min(...lngs) };
  const b = { lat: Math.min(...lats), lng: Math.max(...lngs) };
  const from = project(a, 0);
  const to = project(b, 0);
  // room for the pins and for the search box over the map
  const fits = (span: number, room: number) => (span > 0 ? Math.log2(Math.max(room - 140, 80) / span) : SPLIT_ZOOM);
  const wanted = Math.floor(Math.min(fits(to.x - from.x, size.width), fits(to.y - from.y, size.height)));
  return { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2, zoom: Math.min(SPLIT_ZOOM, Math.max(zoom + 1, wanted)) };
}
