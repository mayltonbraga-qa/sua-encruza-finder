import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

/** Puts a removed favorite back exactly as it was (same id and date, so the same place in the list). */
export async function restoreFavorite(row: Tables<"favorites">): Promise<void> {
  const { error } = await supabase.from("favorites").insert(row);
  if (error) throw error;
}
