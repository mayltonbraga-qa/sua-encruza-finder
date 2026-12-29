import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { snapCenter, within } from "@/lib/crossings-cache";
import { createLocalCrossingStore } from "@/lib/crossings-local-cache";
import { formatRadius } from "@/lib/crossings";
import type { Center } from "@/lib/last-center";
import { makeLatest } from "@/lib/latest";
import { SHOWN_FRESH_MS, type ShownPlaces } from "@/lib/map-session";
import { findPlaces } from "@/lib/places.functions";
import { fetchPlaces, getPlacesCached, peekPlaces, placesKey, type PowerPlace } from "@/lib/places";

const ANSWER_LIMIT_MS = 20000; // a wide search reads more of the map than a crossings search
const LOCAL_PREFIX = "se.places.";
const localStore = () => createLocalCrossingStore<PowerPlace>(window.localStorage, Date.now, LOCAL_PREFIX);

const samePoint = (a: Center, b: Center) => a.lat === b.lat && a.lng === b.lng;

/** Power places around `center`. Searches only while `enabled`; a smaller radius comes from the list on screen. */
export function usePlaces(center: Center | null, radius: number, enabled: boolean, before: ShownPlaces | null) {
  const find = useServerFn(findPlaces);
  const [shown, setShown] = useState<ShownPlaces | null>(before);
  const shownRef = useRef(shown);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(makeLatest());

  const show = useCallback((next: ShownPlaces | null) => {
    shownRef.current = next;
    setShown(next);
  }, []);

  const search = useCallback(async (point: Center, wanted: number) => {
    const mine = latest.current.next();
    const isLatest = () => latest.current.isCurrent(mine);
    setLoading(true);
    setProblem(null);
    if (shownRef.current && !samePoint(shownRef.current.point, point)) show(null);

    const answer = (async () => {
      const r = await find({ data: { lat: point.lat, lng: point.lng, radius: wanted } }).catch(
        (e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : "servidor indisponível" }),
      );
      if (r.ok) {
        if (r.places.length > 0 && r.source !== "stale-cache") {
          try {
            void localStore().set(placesKey(snapCenter(point), wanted), r.places);
          } catch { /* storage blocked: the next search asks the server again */ }
        }
        return { places: r.places, stale: r.source === "stale-cache" };
      }
      console.warn("[places] servidor falhou, consultando direto:", r.reason);
      const direct = await getPlacesCached({ store: localStore(), fetcher: fetchPlaces }, point, wanted);
      return { places: direct.crossings, stale: direct.source === "stale-cache" };
    })();
    const saved = "Mostrando dados salvos desta região. Não foi possível atualizá-los agora.";
    const apply = (places: PowerPlace[], stale: boolean) => {
      show({ places, point, radius: wanted, at: stale ? 0 : Date.now() });
      setProblem(stale ? saved : null);
    };

    try {
      const limited = within(answer, ANSWER_LIMIT_MS);
      limited.catch(() => {}); // handled below, after the saved copy is on screen
      let stored: PowerPlace[] | null = null;
      try { stored = await peekPlaces(localStore(), point, wanted); } catch { /* storage blocked */ }
      if (!isLatest()) return;
      if (stored) show({ places: stored, point, radius: wanted, at: 0 });
      const r = await limited;
      if (isLatest()) apply(r.places, r.stale);
    } catch (e) {
      if (!isLatest()) return;
      console.warn("[places] consulta indisponível", e);
      const kept = shownRef.current;
      setProblem(!kept
        ? "A busca está temporariamente indisponível. Tente novamente em instantes."
        : kept.radius >= wanted ? saved
        : `Não foi possível buscar em até ${formatRadius(wanted)} agora. Mostrando o que há em até ${formatRadius(kept.radius)}.`);
      // A slow server may still answer.
      answer.then((late) => { if (isLatest()) apply(late.places, late.stale); }).catch(() => { /* already reported */ });
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [find, show]);

  useEffect(() => {
    if (!enabled || !center) return;
    const cur = shownRef.current;
    const covered = cur && samePoint(cur.point, center) && cur.radius >= radius && Date.now() - cur.at < SHOWN_FRESH_MS;
    if (!covered) {
      void search(center, radius);
      return;
    }
    latest.current.next(); // a wider search still running is no longer wanted
    setLoading(false);
    setProblem(null);
  }, [center, radius, enabled, search]);

  const retry = useCallback(() => { if (center) void search(center, radius); }, [center, radius, search]);
  return { shown, loading, problem, retry };
}
