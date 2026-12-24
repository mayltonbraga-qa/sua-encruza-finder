import { createServerFn } from "@tanstack/react-start";
import { parseArea, parseSearchCity } from "./geocode-utils";
import { askGoogleGeocoder, geocodeAddress } from "./google-geocode";

export const reverseGeocode = createServerFn({ method: "GET" })
  .inputValidator((d: { lat: number; lng: number }) => ({
    lat: Number(d.lat),
    lng: Number(d.lng),
  }))
  .handler(async ({ data }) => {
    const answer = await askGoogleGeocoder({ latlng: `${data.lat},${data.lng}` });
    const first = answer.ok ? answer.results[0] : undefined;
    return {
      address: first?.formatted_address ?? null,
      // "Bairro, Cidade - UF": the house number Google guesses near a crossing is not reliable.
      area: parseArea(first?.address_components),
      municipality: parseSearchCity(first?.address_components),
    };
  });

export const geocode = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => ({ q: String(d.q ?? "").slice(0, 200) }))
  .handler(({ data }) => geocodeAddress(data.q));
