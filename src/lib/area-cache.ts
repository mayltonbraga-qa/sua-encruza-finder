// Remembers "bairro, cidade" per place for this visit, so the same point never shows
// "Região não identificada" after it was resolved once.

const memo = new Map<string, string>();

/** ~1 m precision: the same crossing always maps to the same key. */
export function areaKey(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function getArea(lat: number, lng: number): string | null {
  return memo.get(areaKey(lat, lng)) ?? null;
}

export function setArea(lat: number, lng: number, area: string): void {
  memo.set(areaKey(lat, lng), area);
}

/**
 * Asks `fetchArea` and tries again (once by default) when the answer is empty, because the
 * geocoder sometimes answers nothing for a moment and the right answer comes seconds later.
 */
export async function resolveArea(
  lat: number,
  lng: number,
  fetchArea: () => Promise<string | null>,
  opts: { retries?: number; waitMs?: number; sleep?: (ms: number) => Promise<void>; isCancelled?: () => boolean } = {},
): Promise<string | null> {
  const cached = getArea(lat, lng);
  if (cached) return cached;
  const retries = opts.retries ?? 1;
  const wait = opts.waitMs ?? 1500;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts.isCancelled?.()) return null;
    let area: string | null = null;
    try {
      area = await fetchArea();
    } catch {
      area = null;
    }
    if (area) {
      setArea(lat, lng, area);
      return area;
    }
    if (attempt < retries) await sleep(wait);
  }
  return null;
}
