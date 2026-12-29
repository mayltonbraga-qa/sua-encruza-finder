import { createServerFn } from "@tanstack/react-start";
import { getCrossingsCached } from "./crossings-cache";
import { databaseStore } from "./database-store";
import { fetchCrossings } from "./overpass";
import type { Crossing } from "./crossings";

export const findCrossings = createServerFn({ method: "POST" })
  .inputValidator((d: { lat: number; lng: number; radius: number }) => {
    const lat = Number(d.lat);
    const lng = Number(d.lng);
    const radius = Number(d.radius);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new Error("Coordenadas inválidas");
    }
    return { lat, lng, radius: Number.isFinite(radius) ? radius : 1000 };
  })
  .handler(async ({ data }) => {
    try {
    const store = databaseStore<Crossing>();
    const { crossings, source } = await getCrossingsCached(
      { store, fetcher: fetchCrossings, log: (m, e) => console.warn(`[crossings] ${m}`, e) },
      { lat: data.lat, lng: data.lng },
      data.radius,
    );
    return { ok: true as const, crossings, source };
    } catch (e) {
      // Return the reason instead of throwing: thrown server errors reach the app as a
      // generic failure and hide what went wrong.
      console.error("[crossings] busca falhou", e);
      const reason = e instanceof Error ? e.message : "erro desconhecido";
      return { ok: false as const, reason: reason.slice(0, 200) };
    }
  });
