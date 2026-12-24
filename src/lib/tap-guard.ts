// After an item leaves a list, the next one slides under the same finger: a double tap would
// remove both. The guard ignores taps while a removal runs and for a moment after it.

export const TAP_GUARD_MS = 700;

export function makeTapGuard(holdMs = TAP_GUARD_MS, now: () => number = Date.now) {
  let running = false;
  let freeAt = 0;
  return {
    /** True when this tap may act; the caller must call `done` when finished. */
    start(): boolean {
      if (running || now() < freeAt) return false;
      running = true;
      return true;
    },
    done(): void {
      running = false;
      freeAt = now() + holdMs;
    },
  };
}
