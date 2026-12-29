import { createServerFn } from "@tanstack/react-start";
import { databaseStore } from "./database-store";
import { fetchPlaces, getPlacesCached, type PowerPlace } from "./places";

export const findPlaces = createServerFn({ method: "POST" })
  .inputValidator((d: { lat: number; lng: number; radius: number }) => {
    const lat = Number(d.lat);
    const lng = Number(d.lng);
    const radius = Number(d.radius);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error("Coordenadas inválidas");
    }
    return { lat, lng, radius: Number.isFinite(radius) ? radius : 5000 };
  })
  .handler(async ({ data }) => {
    try {
      const { crossings: places, source } = await getPlacesCached(
        { store: databaseStore<PowerPlace>(), fetcher: fetchPlaces, log: (m, e) => console.warn(`[places] ${m}`, e) },
        { lat: data.lat, lng: data.lng },
        data.radius,
      );
      return { ok: true as const, places, source };
    } catch (e) {
      console.error("[places] busca falhou", e);
      const reason = e instanceof Error ? e.message : "erro desconhecido";
      return { ok: false as const, reason: reason.slice(0, 200) };
    }
  });
