import type { Crossing } from "./crossings";
import type { Center } from "./last-center";

// What a visitor was doing when they left to sign in, so they come back to the same place. Kept in
// sessionStorage (this tab only) because "Entrar com Google" reloads the whole app.

const PLACE_KEY = "se.loginReturn";
const DRAFT_KEY = "se.ratingDraft";
const MAX_AGE_MS = 60 * 60 * 1000;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface LoginReturn {
  crossing: Crossing;
  center: Center | null;
}
export interface RatingDraft {
  osmNodeId: number;
  stars: number;
  text: string;
}

/** This tab's storage, or one that keeps nothing when the browser blocks it. */
export function tabStorage(): StorageLike {
  try {
    return window.sessionStorage;
  } catch {
    return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
}

function read<T>(storage: StorageLike, key: string, now: number): T | null {
  try {
    const v = JSON.parse(storage.getItem(key) ?? "null") as { at: number; value: T } | null;
    return v && now - v.at < MAX_AGE_MS ? v.value : null;
  } catch {
    return null; // blocked or damaged storage
  }
}
function write(storage: StorageLike, key: string, value: unknown, now: number): void {
  try {
    storage.setItem(key, JSON.stringify({ at: now, value }));
  } catch { /* storage blocked: the visitor just starts over */ }
}
function clear(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch { /* storage blocked */ }
}

export const saveLoginReturn = (s: StorageLike, v: LoginReturn, now = Date.now()) => write(s, PLACE_KEY, v, now);
export const peekLoginReturn = (s: StorageLike, now = Date.now()) => read<LoginReturn>(s, PLACE_KEY, now);
export const clearLoginReturn = (s: StorageLike) => clear(s, PLACE_KEY);

/** Keeps what was written; an empty form forgets it. */
export function saveDraft(s: StorageLike, d: RatingDraft, now = Date.now()): void {
  if (d.stars === 0 && !d.text.trim()) {
    if (loadDraft(s, d.osmNodeId, now)) clearDraft(s);
  } else write(s, DRAFT_KEY, d, now);
}
export function loadDraft(s: StorageLike, osmNodeId: number, now = Date.now()): RatingDraft | null {
  const d = read<RatingDraft>(s, DRAFT_KEY, now);
  return d?.osmNodeId === osmNodeId ? d : null;
}
export const clearDraft = (s: StorageLike) => clear(s, DRAFT_KEY);
