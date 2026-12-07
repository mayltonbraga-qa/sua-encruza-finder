import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const HISTORY_KEEP = 30;

export function normalizeQuery(q: string): string {
  return q.replace(/\s+/g, " ").trim().slice(0, 200);
}

/**
 * Saves a search in the user's history (if logged in). Never throws: history is
 * a convenience and must not break the search.
 * NOTE: supabase-js queries only run when awaited, so every call below is awaited.
 */
export async function recordSearch(
  client: SupabaseClient<Database>,
  entry: { query: string; lat: number; lng: number },
): Promise<void> {
  try {
    const query = normalizeQuery(entry.query);
    if (!query) return;
    const { data: u } = await client.auth.getUser();
    if (!u.user) return;

    // Same place searched again moves to the top instead of duplicating.
    await client.from("history").delete().eq("user_id", u.user.id).eq("query", query);
    const { error } = await client
      .from("history")
      .insert({ user_id: u.user.id, query, latitude: entry.lat, longitude: entry.lng });
    if (error) throw error;

    // Keep only the most recent HISTORY_KEEP rows.
    const { data: old } = await client
      .from("history")
      .select("id")
      .eq("user_id", u.user.id)
      .order("created_at", { ascending: false })
      .range(HISTORY_KEEP, HISTORY_KEEP + 99);
    if (old && old.length) {
      await client.from("history").delete().in("id", old.map((r) => r.id));
    }
  } catch (e) {
    console.warn("[history] não foi possível salvar a busca", e);
  }
}
