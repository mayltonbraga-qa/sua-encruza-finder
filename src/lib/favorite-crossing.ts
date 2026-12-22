import type { Crossing, CrossingType } from "./crossings";

export interface SavedCrossing {
  osm_node_id: number | null;
  crossing_type: string;
  latitude: number;
  longitude: number;
}

/** Saved coordinates open immediately; never guess traffic or another place's identity. */
export function favoriteCrossing(favorite: SavedCrossing, candidates: Crossing[] = []): Crossing {
  const match = favorite.osm_node_id != null
    ? candidates.find((item) => item.id === favorite.osm_node_id)
    : undefined;
  const type: CrossingType = favorite.crossing_type === "cruz" || favorite.crossing_type === "t"
    ? favorite.crossing_type : "multipla";
  if (match) {
    const { distanceMeters: _distance, ...place } = match;
    return place;
  }
  return {
    id: favorite.osm_node_id ?? 0,
    lat: favorite.latitude,
    lng: favorite.longitude,
    type,
    degree: type === "cruz" ? 4 : type === "t" ? 3 : 0,
    streets: [],
  };
}