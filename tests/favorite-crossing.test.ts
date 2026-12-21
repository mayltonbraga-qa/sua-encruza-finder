import { strict as assert } from "node:assert";
import { favoriteCrossing } from "../src/lib/favorite-crossing";
import type { Crossing } from "../src/lib/crossings";

const saved = { osm_node_id: 42, crossing_type: "t", latitude: -22, longitude: -46 };
const fallback = favoriteCrossing(saved);
assert.equal(fallback.id, 42);
assert.equal(fallback.lat, -22);
assert.equal(fallback.lng, -46);
assert.equal(fallback.traffic, undefined);
const neighbor: Crossing = { id: 43, lat: -22, lng: -46, type: "cruz", degree: 4, streets: ["Outra rua"], traffic: "alta" };
assert.deepEqual(favoriteCrossing(saved, [neighbor]), fallback);
const exact: Crossing = { ...neighbor, id: 42, streets: ["Rua A", "Rua B"], distanceMeters: 5 };
assert.equal(favoriteCrossing(saved, [neighbor, exact]).traffic, "alta");
assert.deepEqual(favoriteCrossing(saved, [exact]).streets, ["Rua A", "Rua B"]);
assert.equal(favoriteCrossing(saved, [exact]).distanceMeters, undefined);
assert.equal(favoriteCrossing({ ...saved, osm_node_id: null }, [exact]).id, 0);
console.log("PASS: saved location opens without provider data, enriches only exact identity and never guesses user distance or legacy reviews");