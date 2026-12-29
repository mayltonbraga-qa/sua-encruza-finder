import { createServerFn } from "@tanstack/react-start";
import { getCrossingsCached, type CacheStore } from "./crossings-cache";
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
    // Admin client only inside the handler: *.functions.ts ships to the client bundle.
    const store: CacheStore = {
      async get(key) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: row, error } = await supabaseAdmin
          .from("crossing_cache")
          .select("payload, fetched_at")
          .eq("cache_key", key)
          .maybeSingle();
        if (error) throw error;
        if (!row) return null;
        return { payload: row.payload as unknown as Crossing[], fetchedAt: Date.parse(row.fetched_at) };
      },
      async set(key, payload) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("crossing_cache")
          .upsert({ cache_key: key, payload: payload as unknown as never, fetched_at: new Date().toISOString() });
        if (error) throw error;
      },
    };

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
