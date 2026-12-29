import { haversine, type Crossing, type CrossingType } from "./crossings";
import { coversRadius } from "./crossings-cache";
import type { Center } from "./last-center";
import type { PlaceKind, PowerPlace } from "./places";

// What the "Mapa" tab was showing, kept in memory while the app is open, so visiting Favoritos or
// Perfil and coming back does not search again nor lose the filters. Written only by effects in the
// browser: on the server this module is shared by every visitor and must stay empty.

/** The results on screen and the search that produced them. */
export interface ShownResults {
  crossings: Crossing[];
  point: Center;
  radius: number;
  at: number;
}

export type MapMode = "encruzilhadas" | "pontos";

/** Power places on screen and the search that produced them. */
export interface ShownPlaces {
  places: PowerPlace[];
  point: Center;
  radius: number;
  at: number;
}

export interface MapSession {
  mode: MapMode;
  placeKind: PlaceKind | null;
  placeRadius: number;
  shownPlaces: ShownPlaces | null;
  center: Center | null;
  query: string;
  radius: number;
  types: ReadonlySet<CrossingType>;
  onlyIsolated: boolean;
  shown: ShownResults | null;
}

let session: MapSession | null = null;
export const getMapSession = () => session;
export const setMapSession = (s: MapSession) => { session = s; };

/** Roads rarely change: within this time a repeated search would bring the same answer. */
export const SHOWN_FRESH_MS = 10 * 60 * 1000;
/** Moving less than this is the same place: the old results stay useful while the new ones load. */
export const SAME_PLACE_M = 300;

export function alreadyShown(shown: ShownResults | null, point: Center, radius: number, now = Date.now()): boolean {
  return !!shown && shown.radius === radius && shown.point.lat === point.lat && shown.point.lng === point.lng
    && now - shown.at < SHOWN_FRESH_MS;
}

export function samePlace(shown: ShownResults | null, point: Center): boolean {
  return !!shown && haversine(shown.point, point) <= SAME_PLACE_M;
}

/** A smaller radius around the same point, taken from the results on screen (null when they do not reach it). */
export function narrowShown(shown: ShownResults | null, point: Center, radius: number): ShownResults | null {
  if (!shown || radius >= shown.radius || shown.point.lat !== point.lat || shown.point.lng !== point.lng) return null;
  if (!coversRadius(shown.crossings, shown.radius, 0, radius)) return null;
  return { ...shown, radius, crossings: shown.crossings.filter((c) => (c.distanceMeters ?? Infinity) <= radius) };
}

/** Same crossings in the same order: replacing the list would only make it jump. */
export function sameResults(a: Crossing[], b: Crossing[]): boolean {
  return a.length === b.length && a.every((c, i) => c.id === b[i].id && c.distanceMeters === b[i].distanceMeters);
}
