import type { CacheStore } from "./crossings-cache";

/**
 * The shared `crossing_cache` table. Crossings and power places use different key prefixes.
 * The admin client is imported only when a method runs: *.functions.ts ships to the client bundle.
 */
export function databaseStore<T>(): CacheStore<T> {
  return {
    async get(key) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row, error } = await supabaseAdmin
        .from("crossing_cache")
        .select("payload, fetched_at")
        .eq("cache_key", key)
        .maybeSingle();
      if (error) throw error;
      if (!row) return null;
      return { payload: row.payload as unknown as T[], fetchedAt: Date.parse(row.fetched_at) };
    },
    async set(key, payload) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin
        .from("crossing_cache")
        .upsert({ cache_key: key, payload: payload as unknown as never, fetched_at: new Date().toISOString() });
      if (error) throw error;
    },
  };
}
