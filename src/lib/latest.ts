// "Latest request wins": when several slow requests are in flight (a search takes 5-13 s),
// only the most recent one may update the screen. Older answers that arrive late are ignored.
export function makeLatest() {
  let n = 0;
  return {
    /** Call when a request starts; keep the id. */
    next: () => ++n,
    /** Ask, after the request finished, whether it is still the newest. */
    isCurrent: (id: number) => id === n,
  };
}
