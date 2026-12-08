// The last position the user was at (GPS or a searched address), kept ONLY on the device
// (localStorage). Used to open the map in the right place when GPS is not available.
// Pure: takes the storage as an argument, so it can be tested.

const KEY = "se.lastCenter";

export interface Center {
  lat: number;
  lng: number;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function parseCenter(raw: string | null): Center | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { lat?: unknown; lng?: unknown };
    const lat = Number(v.lat);
    const lng = Number(v.lng);
    if (typeof v.lat === "boolean" || typeof v.lng === "boolean") return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}

export function loadCenter(storage: StorageLike): Center | null {
  try {
    return parseCenter(storage.getItem(KEY));
  } catch {
    return null; // storage blocked (private mode, etc.)
  }
}

export function saveCenter(storage: StorageLike, c: Center): void {
  try {
    storage.setItem(KEY, JSON.stringify({ lat: c.lat, lng: c.lng }));
  } catch {
    /* storage blocked: nothing to do */
  }
}
