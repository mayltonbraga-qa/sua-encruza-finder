import type { Crossing, CrossingType } from "./crossings";

// Type filter semantics: NOTHING selected = show every type. Selecting types shows only those.
// (Before, all three buttons looked selected and tapping one switched that type OFF, which
// nobody expects from a filter.)

export interface FilterState {
  types: ReadonlySet<CrossingType>;
  onlyIsolated: boolean;
}

export function applyFilters(list: Crossing[], f: FilterState): Crossing[] {
  const all = f.types.size === 0;
  return list.filter((c) => (all || f.types.has(c.type)) && (!f.onlyIsolated || c.isolated === true));
}

/** How many of each type exist, respecting only the "pouca movimentação" switch (so chip numbers match what you would see). */
export function countByType(list: Crossing[], onlyIsolated: boolean): Record<CrossingType, number> {
  const out: Record<CrossingType, number> = { cruz: 0, t: 0, multipla: 0 };
  for (const c of list) if (!onlyIsolated || c.isolated) out[c.type]++;
  return out;
}

export function toggleType(types: ReadonlySet<CrossingType>, t: CrossingType): Set<CrossingType> {
  const n = new Set(types);
  if (n.has(t)) n.delete(t);
  else n.add(t);
  return n;
}

/** Number shown on the "Filtros" button. */
export function activeFilterCount(f: FilterState, radius: number, defaultRadius: number): number {
  return (f.types.size > 0 ? 1 : 0) + (f.onlyIsolated ? 1 : 0) + (radius !== defaultRadius ? 1 : 0);
}
