import { parseSearchCity, type AddressComponent } from "../src/lib/geocode-utils";
import { strict as assert } from "node:assert";

const c = (type: string, long_name: string, short_name = long_name): AddressComponent => ({ types: [type], long_name, short_name });
const region = [c("administrative_area_level_1", "São Paulo", "SP"), c("country", "Brasil", "BR")];
const expected = { city: "Mogi Guaçu", state: "SP", country: "BR" };
assert.deepEqual(parseSearchCity([...region, c("administrative_area_level_2", "Mogi Guaçu"), c("route", "Rua privada"), c("street_number", "125"), c("neighborhood", "Bairro privado")]), expected);
assert.deepEqual(parseSearchCity([...region, c("locality", "Mogi Guaçu")]), expected);
assert.deepEqual(parseSearchCity([...region, c("administrative_area_level_2", "Mogi Guaçu"), c("locality", "Outra cidade")]), expected);
assert.equal(parseSearchCity([...region, c("neighborhood", "Bairro privado")]), null);
assert.equal(parseSearchCity([c("locality", "Mogi Guaçu")]), null);
assert.equal(parseSearchCity(undefined), null);
assert.equal(parseSearchCity([...region, c("locality", "x".repeat(101))]), null);
console.log("PASS: city/state/country only; municipality preference; no address fallback; incomplete places skipped");