import { useCallback, useEffect, useRef, useState } from "react";
import type { Center } from "@/lib/last-center";
import { makeLatest } from "@/lib/latest";
import type { ShownPlaces } from "@/lib/map-session";
import { loadPlaces } from "@/lib/place-tiles";

const samePoint = (a: Center, b: Center) => a.lat === b.lat && a.lng === b.lng;

/** Power places around `center`. Loads only while `enabled`; a smaller radius comes from the list on screen. */
export function usePlaces(center: Center | null, radius: number, enabled: boolean, before: ShownPlaces | null) {
  const [shown, setShown] = useState<ShownPlaces | null>(before);
  const shownRef = useRef(shown);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(makeLatest());

  const show = useCallback((next: ShownPlaces | null) => {
    shownRef.current = next;
    setShown(next);
  }, []);

  const load = useCallback(async (point: Center, wanted: number) => {
    const mine = latest.current.next();
    const isLatest = () => latest.current.isCurrent(mine);
    setLoading(true);
    setProblem(null);
    if (shownRef.current && !samePoint(shownRef.current.point, point)) show(null);
    try {
      const places = await loadPlaces(point, wanted);
      if (isLatest()) show({ places, point, radius: wanted });
    } catch (e) {
      console.warn("[places] não foi possível carregar", e);
      if (isLatest()) setProblem("Não foi possível carregar os pontos de força. Confira sua internet e tente novamente.");
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [show]);

  useEffect(() => {
    if (!enabled || !center) return;
    const cur = shownRef.current;
    if (!cur || !samePoint(cur.point, center) || cur.radius < radius) {
      void load(center, radius);
      return;
    }
    latest.current.next(); // a wider load still running is no longer wanted
    setLoading(false);
    setProblem(null);
  }, [center, radius, enabled, load]);

  const retry = useCallback(() => { if (center) void load(center, radius); }, [center, radius, load]);
  return { shown, loading, problem, retry };
}
