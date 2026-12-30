import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/AppShell";
import { Logo } from "@/components/Logo";
import { LoadingLogo } from "@/components/LoadingLogo";
import openingLogo from "@/assets/logo-512.webp.asset.json";
import { InAppBrowserBanner } from "@/components/InAppBrowserBanner";
import { CrossingMap } from "@/components/CrossingMap"; // tiny (1 KB): loading it apart only added a round trip before the map
import { CityChips } from "@/components/CityChips";
import { PlacesSection } from "@/components/PlacesSection";
import { usePlaces } from "@/hooks/use-places";
import { isPlace, type PlaceKind, type PowerPlace, type Spot } from "@/lib/places";
import { HowItWorks } from "@/components/HowItWorks";
import { GEO_ATTEMPTS, describeGeoProblem, requestPosition, type GeoProblem } from "@/lib/geolocate";
import { detectInAppBrowser } from "@/lib/inapp-browser";
import { SHARE_IMAGE } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findCrossings } from "@/lib/crossings.functions";
import { crossingsFromCopy } from "@/lib/crossing-tiles";
import { peekCrossingsLocal, saveCrossingsLocal } from "@/lib/crossings-local-cache";
import { FINAL_LIMIT, within } from "@/lib/crossings-cache";
import { alreadyShown, getMapSession, loadView, narrowShown, samePlace, sameResults, saveView, setMapSession, type MapMode, type ShownResults } from "@/lib/map-session";
import { clearLoginReturn, peekLoginReturn, tabStorage, type LoginReturn } from "@/lib/login-return";
import { formatDistance, formatFound, TYPE_SHORT, type Crossing, type CrossingType, crossingTitle } from "@/lib/crossings";
import { geocode, reverseGeocode } from "@/lib/geocode.functions";
import type { parseSearchCity } from "@/lib/geocode-utils";
import { matchQuickCity, type QuickCity } from "@/lib/quick-cities";
import { supabase } from "@/integrations/supabase/client";
import { recordSearch } from "@/lib/history";
import { describeOrigin, loadCenter, saveCenter, type Center } from "@/lib/last-center";
import { SPLASH_MAX_MS, SPLASH_MIN_MS, splashDone, splashWait } from "@/lib/splash";
import { loadGoogleMaps } from "@/lib/google-maps";
import { mapPreloadScript } from "@/lib/map-preload";
import { makeLatest } from "@/lib/latest";
import { activeFilterCount, applyFilters, countByType, toggleType as toggleTypeIn } from "@/lib/filters";
import { Search, Locate, Loader2, SlidersHorizontal, MapPin } from "lucide-react";
import { toast } from "sonner";

/** Start downloading Google Maps while we still wait for a position, so it is ready when the position arrives. */
const warmMap = () => { loadGoogleMaps().catch(() => {}); };
// The opening screen belongs to the first page load, not to every return to the "Mapa" tab.
let openingShown = false;
const PlaceSheet = lazy(() => import("@/components/PlaceSheet").then((m) => ({ default: m.PlaceSheet })));

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "preload", as: "image", href: openingLogo.url, fetchPriority: "high" }],
    // Who already has a position downloads the map script together with the app, not after it.
    scripts: [{ children: mapPreloadScript() }],
    meta: [
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: SHARE_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Sua Encruza — Encontre sua encruzilhada, com dois tridentes cruzados" },
      { name: "twitter:image", content: SHARE_IMAGE },
      { title: "Sua Encruza — Encontre sua encruzilhada" },
      { name: "description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
      { property: "og:title", content: "Sua Encruza — Encontre sua encruzilhada" },
      { property: "og:description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
      { name: "twitter:title", content: "Sua Encruza — Encontre sua encruzilhada" },
      { name: "twitter:description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
    ],
  }),
  // Lets the profile screen reopen a past search: /?lat=..&lng=..&q=..
  validateSearch: (s: Record<string, unknown>): { lat?: number; lng?: number; q?: string } => {
    const lat = Number(s.lat);
    const lng = Number(s.lng);
    const ok = s.lat != null && s.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    return ok ? { lat, lng, q: typeof s.q === "string" ? s.q.slice(0, 200) : undefined } : {};
  },
  component: HomePage,
});


const DEFAULT_RADIUS = 1000;
/** The person gets an answer (results, saved results or an error) within this time. */
const ANSWER_LIMIT_MS = 13000;
/** Pause before the one automatic new try. */
const RETRY_DELAY_MS = 500;
/** Our own copy of the region is a file of this site: past this wait, ask the server instead. */
const COPY_LIMIT_MS = 4000;
const SAVED_DATA = "Mostrando dados salvos desta região. Não foi possível atualizá-los agora.";
const NO_CROSSINGS: Crossing[] = [];
const NO_PLACES: PowerPlace[] = [];
const MODES: { value: MapMode; label: string }[] = [
  { value: "encruzilhadas", label: "Encruzilhadas" },
  { value: "pontos", label: "Pontos de força" },
];
/** Map zoom that shows about the chosen distance on a phone. */
const PLACE_ZOOM: Record<number, number> = { 5000: 12, 10000: 11, 20000: 10 };
const RADIUS_OPTIONS = [
  { label: "500 m", value: 500 },
  { label: "1 km", value: 1000 },
  { label: "5 km", value: 5000 },
] as const;

const TYPE_OPTIONS: { label: string; value: CrossingType }[] = [
  { label: "Cruz", value: "cruz" },
  { label: "T", value: "t" },
  { label: "Múltiplas", value: "multipla" },
];

function HomePage() {
  const [minElapsed, setMinElapsed] = useState(openingShown);
  const [maxElapsed, setMaxElapsed] = useState(openingShown);
  useEffect(() => {
    openingShown = true;
    const sinceLoad = performance.now();
    const minWait = splashWait(SPLASH_MIN_MS, sinceLoad);
    if (minWait === 0) setMinElapsed(true);
    const a = setTimeout(() => setMinElapsed(true), minWait);
    const b = setTimeout(() => setMaxElapsed(true), splashWait(SPLASH_MAX_MS, sinceLoad));
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);

  // What this tab was showing before a visit to another one (null on the first load).
  const [before] = useState(getMapSession);
  const [center, setCenter] = useState<Center | null>(before?.center ?? null);
  // Where the map opens while the GPS answers: the last position of this same person, never a guess.
  const [lastView, setLastView] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  // The results on screen together with the place and radius they belong to.
  const [shown, setShown] = useState<ShownResults | null>(before?.shown ?? null);
  const shownRef = useRef(shown);
  const show = useCallback((next: ShownResults | null) => {
    const cur = shownRef.current;
    // Same answer again: keep the list as it is, so it does not jump back to the top 50.
    const same = next && cur && sameResults(cur.crossings, next.crossings);
    shownRef.current = same ? { ...next, crossings: cur.crossings } : next;
    setShown(shownRef.current);
  }, []);
  const crossings = shown?.crossings ?? NO_CROSSINGS;
  const failedRadius = useRef<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchProblem, setSearchProblem] = useState<string | null>(null);
  const [radius, setRadius] = useState<number>(before?.radius ?? DEFAULT_RADIUS);
  const [activeTypes, setActiveTypes] = useState<ReadonlySet<CrossingType>>(before?.types ?? new Set()); // empty = show every type
  const [onlyIsolated, setOnlyIsolated] = useState(before?.onlyIsolated ?? false);
  const [selected, setSelected] = useState<Spot | null>(null);
  const [mode, setMode] = useState<MapMode>(before?.mode ?? "encruzilhadas");
  const [placeKind, setPlaceKind] = useState<PlaceKind | null>(before?.placeKind ?? null); // null = every kind
  const [placeRadius, setPlaceRadius] = useState(before?.placeRadius ?? 5000);
  const [query, setQuery] = useState(before?.query ?? "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [geoConsent, setGeoConsent] = useState<"pending" | "granted" | "denied">("pending");
  const [consentLoaded, setConsentLoaded] = useState(false);
  const [viewLoaded, setViewLoaded] = useState(false);
  // Back from signing in: reopen the crossing the visitor was looking at.
  const resume = useRef<LoginReturn | null>(null);
  useEffect(() => {
    // Reloaded page: the same choice as before (a visit to another tab already keeps it in memory).
    const saved = before ? null : loadView(tabStorage());
    if (saved) {
      setMode(saved.mode);
      setPlaceKind(saved.placeKind);
      setPlaceRadius(saved.placeRadius);
    }
    setViewLoaded(true);
    resume.current = peekLoginReturn(tabStorage());
    clearLoginReturn(tabStorage());
    if (!resume.current) return;
    setSelected(resume.current.crossing);
    setMode(isPlace(resume.current.crossing) ? "pontos" : "encruzilhadas");
  }, [before]);
  useEffect(() => {
    if (viewLoaded) saveView(tabStorage(), { mode, placeKind, placeRadius });
  }, [viewLoaded, mode, placeKind, placeRadius]);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem("se.geoConsent");
      setGeoConsent(v === "granted" || v === "denied" ? v : "pending");
      if (v === "granted") {
        const last = loadCenter(window.localStorage);
        if (last) setLastView({ ...last, zoom: 16 });
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
    setConsentLoaded(true);
  }, []);
  // The opening screen ends when there is a position (0.6 s at least, 2.5 s at most, since the page load).
  const splashOut = splashDone({ minElapsed, maxElapsed, hasCenter: center !== null, geoConsent });
  const geo = useServerFn(geocode);
  const reverse = useServerFn(reverseGeocode);
  const find = useServerFn(findCrossings);
  const searchCity = useRef<{ lat: number; lng: number; municipality: ReturnType<typeof parseSearchCity> } | null>(null);

  const [locating, setLocating] = useState(false);
  // Why we have no position (shown as a permanent message, not a toast that disappears).
  const [geoProblem, setGeoProblem] = useState<GeoProblem | null>(null);
  // The user gave up waiting / it failed: do not put the permission prompt back in front of the map.
  const [geoGaveUp, setGeoGaveUp] = useState(false);
  const cancelLocate = useRef<(() => void) | null>(null);
  const locateToast = useRef<string | number | undefined>(undefined);
  const [inApp, setInApp] = useState<string | null>(null);
  useEffect(() => { setInApp(detectInAppBrowser(navigator.userAgent)); }, []);
  const listRef = useRef<HTMLUListElement>(null);
  const latestSearch = useRef(makeLatest());
  const latestAddress = useRef(makeLatest());

  const locate = useCallback(() => {
    if (typeof window === "undefined") return;
    cancelLocate.current?.(); // never two requests at once
    setGeoProblem(null);
    setGeoGaveUp(false);
    if (!("geolocation" in navigator)) {
      setGeoProblem("unsupported");
      toast.error("Geolocalização indisponível neste navegador");
      setCenter((c) => c ?? loadCenter(window.localStorage));
      return;
    }
    if (!window.isSecureContext) {
      setGeoProblem("insecure");
      toast.error("Acesso à localização exige HTTPS");
      setCenter((c) => c ?? loadCenter(window.localStorage));
      return;
    }

    warmMap();
    setLocating(true);
    const toastId = toast.loading("Localizando você…", { description: "Procurando sua posição" });
    locateToast.current = toastId;

    // Up to ~22 s in total, even if the browser never answers (Instagram/Facebook/TikTok browsers
    // often never answer). The old code could wait 70 s with no way out.
    cancelLocate.current = requestPosition({
      geolocation: navigator.geolocation,
      onAttempt: (i, total, label) => {
        toast.loading("Localizando você…", { id: toastId, description: `Tentativa ${i + 1} de ${total} (${label})` });
      },
      onSuccess: (p, i) => {
        cancelLocate.current = null;
        setLocating(false);
        setGeoProblem(null);
        const here: Center = { lat: p.coords.latitude, lng: p.coords.longitude, origin: { from: "gps" } };
        setCenter(here);
        saveCenter(window.localStorage, here);
        window.localStorage.setItem("se.geoConsent", "granted");
        setGeoConsent("granted");
        toast.success("Localização obtida", {
          id: toastId,
          description: `Precisão ~${Math.round(p.coords.accuracy)} m (${GEO_ATTEMPTS[i].label})`,
        });
      },
      onDenied: () => {
        cancelLocate.current = null;
        setLocating(false);
        setGeoProblem("denied");
        setGeoGaveUp(true);
        toast.error("Permissão de localização negada", {
          id: toastId,
          description: "Ative no cadeado ao lado do endereço e tente novamente.",
        });
        window.localStorage.setItem("se.geoConsent", "denied");
        setGeoConsent("denied");
        setCenter((c) => c ?? loadCenter(window.localStorage));
      },
      onFail: (reason) => {
        // We do NOT fall back to an IP lookup: that would send the IP to a third party without consent.
        cancelLocate.current = null;
        setLocating(false);
        setGeoProblem(reason);
        setGeoGaveUp(true);
        toast.message("Não conseguimos sua localização", {
          id: toastId,
          description: "Digite uma cidade ou bairro na busca.",
        });
        setCenter((c) => c ?? loadCenter(window.localStorage));
      },
    });
  }, []);

  // "Digitar o endereço": stop waiting for the GPS and go to the search box.
  const typeInstead = useCallback(() => {
    cancelLocate.current?.();
    cancelLocate.current = null;
    if (locateToast.current != null) toast.dismiss(locateToast.current);
    setLocating(false);
    setGeoGaveUp(true);
    setTimeout(() => document.getElementById("address-search")?.focus(), 50);
  }, []);

  const skipGeo = useCallback(() => {
    cancelLocate.current?.();
    cancelLocate.current = null;
    setLocating(false);
    window.localStorage.setItem("se.geoConsent", "denied");
    setGeoConsent("denied");
    setCenter((c) => c ?? loadCenter(window.localStorage));
  }, []);

  // Runs once (and when the URL asks for another place). It must NOT depend on
  // `center`: locate() sets the center, which used to trigger locate() again in a
  // loop and overwrite address searches with the GPS position.
  const urlSearch = Route.useSearch();
  const fromUrl = urlSearch.lat != null && urlSearch.lng != null;
  useEffect(() => {
    if (urlSearch.lat != null && urlSearch.lng != null) {
      const city = matchQuickCity(urlSearch.q); // saved in the history before the city had one point only
      const place: Center = {
        lat: city?.lat ?? urlSearch.lat,
        lng: city?.lng ?? urlSearch.lng,
        ...(urlSearch.q && { origin: { from: "busca", label: urlSearch.q } }),
      };
      // This effect runs again when the consent is read: a new object would repeat the search.
      setCenter((c) => (c?.lat === place.lat && c.lng === place.lng ? c : place));
      if (urlSearch.q) setQuery(urlSearch.q);
      return;
    }
    if (!consentLoaded) return;
    if (center) return; // coming back to this tab: stay where the person was
    if (resume.current) {
      setCenter(resume.current.center ?? { lat: resume.current.crossing.lat, lng: resume.current.crossing.lng });
      return;
    }
    if (geoConsent === "granted") locate();
    else if (geoConsent === "denied") setCenter((c) => c ?? loadCenter(window.localStorage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch.lat, urlSearch.lng, consentLoaded]);

  const search = useCallback(async (point: Center, wanted: number, announce = false) => {
    // Several searches can overlap: only the newest may update the screen.
    const mine = latestSearch.current.next();
    const isLatest = () => latestSearch.current.isCurrent(mine);
    setLoading(true);
    setSearchProblem(null);
    failedRadius.current = null;
    // The same place keeps its results until the new ones arrive; another place starts empty.
    if (shownRef.current && !samePlace(shownRef.current, point)) {
      show(null);
      setSelected(null);
    }

    // Regions without our own copy: only our server asks Overpass. It has the shared cache
    // and keeps the person's IP away from the public servers.
    const ask = () => find({ data: { lat: point.lat, lng: point.lng, radius: wanted } }).catch(
      (e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : "servidor indisponível" }),
    );
    const answer = (async () => {
      const copy = await within(crossingsFromCopy(point, wanted), COPY_LIMIT_MS).catch((e: unknown) => {
        console.warn("[crossings] cópia da região indisponível:", e);
        return null;
      });
      if (copy) {
        if (copy.length > 0) void saveCrossingsLocal(point, wanted, copy);
        return { crossings: copy, stale: false };
      }
      let r = await ask();
      if (!r.ok && isLatest()) {
        // The public servers often refuse one request and accept the next one.
        console.warn("[crossings] nova tentativa:", r.reason);
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        if (isLatest()) r = await ask();
      }
      if (r.ok) {
        // Kept on the device too, so the same search opens at once next time.
        if (r.crossings.length > 0 && r.source !== "stale-cache") void saveCrossingsLocal(point, wanted, r.crossings);
        return { crossings: r.crossings, stale: r.source === "stale-cache" };
      }
      throw new Error(r.reason);
    })();

    const apply = (data: Crossing[], stale: boolean) => {
      show({ crossings: data, point, radius: wanted, at: stale ? 0 : Date.now() });
      setSearchProblem(stale ? SAVED_DATA : null);
      // Count completed searches without delaying results or exposing the address/position.
      void (async () => {
        try {
          const cached = searchCity.current;
          const municipality = cached?.lat === point.lat && cached.lng === point.lng
            ? cached.municipality
            : (await reverse({ data: { lat: point.lat, lng: point.lng } })).municipality;
          if (!isLatest() || !municipality) return;
          searchCity.current = { ...point, municipality };
          window.__lovableEvents?.track?.("project.crossing_city_searched", {
            city: municipality.city,
            state: municipality.state,
            country: municipality.country,
          });
        } catch { /* Analytics must never interrupt a usable search. */ }
      })();
    };

    try {
      const limited = within(answer, ANSWER_LIMIT_MS);
      limited.catch(() => {}); // handled below, after the saved copy is on screen
      const saved = await peekCrossingsLocal(point, wanted);
      if (!isLatest()) return;
      if (saved && !(shownRef.current?.radius === wanted && samePlace(shownRef.current, point))) {
        show({ crossings: saved, point, radius: wanted, at: 0 });
      }
      const { crossings: data, stale } = await limited;
      if (!isLatest()) return; // an older search finishing late
      apply(data, stale);
      if (data.length === 0) {
        toast.message("Nenhuma encruzilhada encontrada neste raio.");
      } else if (announce) {
        // The button was pressed: confirm it worked and bring the results into view.
        toast.success(formatFound(data.length, wanted));
        requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
    } catch (e) {
      if (!isLatest()) return;
      console.warn("[crossings] consulta indisponível", e);
      const kept = shownRef.current;
      if (!kept) {
        setSearchProblem("A busca está temporariamente indisponível. Tente novamente em instantes.");
      } else if (kept.radius === wanted) {
        setSearchProblem(SAVED_DATA);
      } else {
        // The selector must say what is really on screen; "Tentar novamente" asks for the failed one.
        failedRadius.current = wanted;
        setRadius(kept.radius);
        setSearchProblem(`Não foi possível buscar em até ${formatDistance(wanted)} agora. Mantivemos os resultados de ${formatDistance(kept.radius)}.`);
      }
      // A slow server may still answer: use it if nothing better is on screen.
      answer.then((late) => {
        if (isLatest() && (!shownRef.current || shownRef.current.radius === wanted)) apply(late.crossings, late.stale);
      }).catch(() => { /* already reported */ });
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [find, reverse, show]);

  /** Searches only when the answer is not already on screen (coming back to this tab, for example). */
  const request = useCallback((point: Center, wanted: number) => {
    const narrower = narrowShown(shownRef.current, point, wanted);
    if (narrower) show(narrower);
    if (!alreadyShown(shownRef.current, point, wanted)) {
      void search(point, wanted);
      return;
    }
    latestSearch.current.next(); // a search still running must not replace it
    setLoading(false);
    setSearchProblem(null);
  }, [search, show]);

  // Auto-search when the center is set. Changing the radius searches in changeRadius.
  const showPlaces = mode === "pontos";
  useEffect(() => { if (center && !showPlaces) request(center, radius); }, [center, request, showPlaces]); // eslint-disable-line react-hooks/exhaustive-deps

  const places = usePlaces(center, placeRadius, showPlaces, before?.shownPlaces ?? null);
  const nearPlaces = useMemo(
    () => (places.shown?.places ?? NO_PLACES).filter((p) => (p.distanceMeters ?? 0) <= placeRadius),
    [places.shown, placeRadius],
  );
  const visiblePlaces = useMemo(() => (placeKind ? nearPlaces.filter((p) => p.kind === placeKind) : nearPlaces), [nearPlaces, placeKind]);

  const changeMode = (m: MapMode) => {
    if (m === mode) return;
    setSelected(null);
    setMode(m);
  };

  const changeRadius = (r: number) => {
    if (r === radius) return;
    setRadius(r);
    if (center) request(center, r);
  };

  const retry = () => {
    if (!center) return;
    const wanted = failedRadius.current ?? radius;
    setRadius(wanted);
    void search(center, wanted, true);
  };

  const clearFilters = () => {
    setActiveTypes(new Set());
    setOnlyIsolated(false);
    changeRadius(DEFAULT_RADIUS);
  };

  // Remembered while the app is open, for the return from Favoritos and Perfil.
  useEffect(() => {
    setMapSession({ center, query, radius, types: activeTypes, onlyIsolated, shown, mode, placeKind, placeRadius, shownPlaces: places.shown });
  }, [center, query, radius, activeTypes, onlyIsolated, shown, mode, placeKind, placeRadius, places.shown]);

  // Moves the map to a chosen place; the crossings search follows the new center.
  const goTo = (place: { lat: number; lng: number }, label: string, municipality: ReturnType<typeof parseSearchCity>) => {
    const point: Center = { lat: place.lat, lng: place.lng, origin: { from: "busca", label } };
    searchCity.current = municipality ? { ...point, municipality } : null;
    setCenter(point);
    saveCenter(window.localStorage, point);
    void recordSearch(supabase, { query: label, lat: place.lat, lng: place.lng });
  };

  const onSearchAddress = async () => {
    const text = query.trim();
    if (!text) return;
    const typed = matchQuickCity(text);
    if (typed) {
      goToCity(typed);
      return;
    }
    warmMap();
    const mine = latestAddress.current.next();
    const isLatest = () => latestAddress.current.isCurrent(mine);
    setLoading(true);
    try {
      const r = await geo({ data: { q: text } });
      if (!isLatest()) return; // another place was chosen meanwhile
      if (r.status === "unavailable") toast.error("Busca indisponível, tente de novo");
      else if (r.lat == null || r.lng == null) toast.error("Endereço não encontrado");
      else {
        const city = matchQuickCity(r.formatted, true);
        if (city) goToCity(city);
        else goTo({ lat: r.lat, lng: r.lng }, r.formatted ?? text, r.municipality);
      }
    } catch (e) {
      // Our own server did not answer (offline, for example).
      console.warn("[geocode] servidor não respondeu", e);
      if (isLatest()) toast.error("Busca indisponível, tente de novo");
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

  // City buttons have fixed positions: they work even when the address search is down.
  const goToCity = (c: QuickCity) => {
    latestAddress.current.next(); // a slower address search must not move the map afterwards
    const label = `${c.city}, ${c.state}`;
    warmMap();
    setQuery(label);
    goTo(c, label, { city: c.city, state: c.state, country: "BR" });
  };

  const visible = useMemo(
    () => applyFilters(crossings, { types: activeTypes, onlyIsolated }),
    [crossings, activeTypes, onlyIsolated],
  );
  const reach = crossings[crossings.length - 1]?.distanceMeters ?? 0;
  const typeCounts = useMemo(() => countByType(crossings, onlyIsolated), [crossings, onlyIsolated]);

  const geoMessage = geoProblem ? describeGeoProblem(geoProblem, inApp) : null;

  // How many filters differ from the defaults (shown on the Filtros button).
  const activeFilters = activeFilterCount({ types: activeTypes, onlyIsolated }, radius, DEFAULT_RADIUS);

  // The list shows 50 at a time (the counter above counts all of them).
  const [pageSize, setPageSize] = useState(50);
  useEffect(() => setPageSize(50), [crossings, activeTypes, onlyIsolated]);

  const toggleType = (t: CrossingType) => setActiveTypes((cur) => toggleTypeIn(cur, t));

  return (
    <AppShell>
      <h1 className="sr-only">Sua Encruza: encontre encruzilhadas perto de você</h1>
      <InAppBrowserBanner />
      {!splashOut && (
        <div className="fixed inset-0 z-[100] bg-gradient-night grid place-items-center">
          <div className="flex flex-col items-center gap-4">
            <LoadingLogo size={160} label="Preparando o mapa" priority />
            <div className="text-center">
              <div className="font-display text-3xl text-gold">Sua Encruza</div>
              <div className="text-xs text-muted-foreground mt-1 italic">
                Encontre o caminho certo para sua caminhada
              </div>
            </div>
          </div>
        </div>
      )}

      {splashOut && geoConsent === "pending" && !fromUrl && !locating && !geoGaveUp && (
        <div className="fixed inset-0 z-[90] bg-background/85 backdrop-blur-sm grid place-items-center px-6 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-gold/30 bg-card shadow-altar p-6 animate-in zoom-in-95">
            <div className="mx-auto mb-4 w-fit"><Logo size={88} /></div>
            <h2 className="font-display text-2xl text-gold text-center">Ative sua localização</h2>
            <p className="text-sm text-muted-foreground mt-2 text-center leading-relaxed">
              Procure o local ideal para sua oferenda, perto de você.
            </p>
            <p className="text-xs text-muted-foreground/80 mt-2 text-center">Seu celular vai pedir permissão em seguida.</p>
            <div className="flex flex-col gap-2 mt-5">
              <Button onClick={locate} className="h-12 bg-brand hover:bg-brand/90 text-brand-foreground font-semibold">
                <MapPin className="h-4 w-4 mr-2" /> Permitir localização
              </Button>
              <Button onClick={() => { skipGeo(); setTimeout(() => document.getElementById("address-search")?.focus(), 50); }} variant="ghost" className="h-10 text-muted-foreground hover:text-foreground">
                <Search className="h-4 w-4 mr-2" /> Buscar por endereço
              </Button>
            </div>
            <Link to="/privacidade" className="block text-center text-xs text-muted-foreground underline underline-offset-2 mt-2">
              Política de privacidade
            </Link>
          </div>
        </div>
      )}

      {/* Map area */}
      <div className={`relative h-[58dvh] ${center ? "" : locating && geoConsent === "granted" ? "min-h-[340px]" : "min-h-[620px]"} overflow-hidden`}>
        {center || lastView ? (
          <CrossingMap
            center={center}
            idleView={lastView ?? undefined}
            crossings={showPlaces ? NO_CROSSINGS : visible}
            places={showPlaces ? visiblePlaces : NO_PLACES}
            onSelectPlace={setSelected}
            zoom={showPlaces ? PLACE_ZOOM[placeRadius] : 16}
            selectedId={selected?.id ?? null}
            onSelect={setSelected}
          />
        ) : (
          // Still map of Brazil: a small local drawing, so Google Maps only loads when there is a place to show.
          // Invisible behind the opening screen, so load-time readings only count what people really see.
          <img src="/brazil-map.svg" alt="" aria-hidden="true" draggable={false} className={`absolute inset-0 h-full w-full object-cover ${splashOut ? "" : "invisible"}`} />
        )}

        {/* No position yet: ask, never assume a city */}
        {!center && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-background/60 backdrop-blur-[2px] px-4 text-center">
            <div className="w-full max-w-sm mt-14 rounded-2xl border border-border bg-card/95 p-5 shadow-altar">
              {locating ? (
                <>
                  <LoadingLogo size={96} label="Localizando você" />
                  <p className="mt-3 text-sm text-muted-foreground">Localizando você…</p>
                  <p className="mt-2 text-xs text-muted-foreground">Demorando? Você pode digitar sua cidade ou bairro.</p>
                  <Button onClick={typeInstead} variant="outline" className="mt-3">
                    <Search className="h-4 w-4 mr-2" /> Digitar o endereço
                  </Button>
                </>
              ) : geoMessage ? (
                <>
                  <div className="mx-auto h-14 w-14 rounded-full grid place-items-center bg-gold/10 border border-gold/40 text-gold">
                    <MapPin className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-xl text-gold mt-4">{geoMessage.title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{geoMessage.body}</p>
                  {geoMessage.canRetry && (
                    <Button onClick={locate} className="mt-4 bg-primary text-primary-foreground hover:bg-primary/90">
                      <Locate className="h-4 w-4 mr-2" /> Tentar de novo
                    </Button>
                  )}
                  <Button onClick={typeInstead} variant="ghost" className="mt-2 text-muted-foreground">
                    <Search className="h-4 w-4 mr-2" /> Digitar o endereço
                  </Button>
                  <CityChips onPick={goToCity} />
                </>
              ) : (
                <>
                  <div className="mx-auto h-14 w-14 rounded-full grid place-items-center bg-gold/10 border border-gold/40 text-gold">
                    <MapPin className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-xl text-gold mt-4">Onde você está?</h2>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                    Digite sua cidade ou bairro na busca acima, ou use a localização do aparelho.
                  </p>
                  <Button onClick={locate} className="mt-4 bg-primary text-primary-foreground hover:bg-primary/90">
                    <Locate className="h-4 w-4 mr-2" /> Usar minha localização
                  </Button>
                  <CityChips onPick={goToCity} />
                </>
              )}
            </div>
          </div>
        )}

        {/* Top search bar */}
        <div className="absolute top-0 inset-x-0 z-20 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
          <div className="flex items-center gap-2 rounded-2xl bg-card/95 backdrop-blur-md border border-border shadow-soft px-2 py-1.5">
            <Logo size={28} />
            <Input
              id="address-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void onSearchAddress(); }}
              placeholder="Buscar endereço ou bairro…"
              aria-label="Buscar endereço ou bairro"
              className="h-9 border-0 bg-transparent shadow-none focus-visible:ring-0 px-1 text-sm"
            />
            <Button size="icon" variant="ghost" onClick={() => void onSearchAddress()} aria-label="Buscar" title="Buscar" className="h-9 w-9 text-gold hover:bg-gold/10">
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Right side controls */}
        {center && <div className="absolute right-3 bottom-4 z-20 flex flex-col items-end gap-2">
          <Button
            onClick={locate}
            disabled={locating}
            aria-label="Usar minha localização"
            title="Usar minha localização"
            className="h-11 rounded-full px-4 gap-2 bg-card border border-gold/30 text-gold hover:bg-card/80 shadow-altar disabled:opacity-70"
          >
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Locate className="h-4 w-4" />}
            <span className="text-xs font-medium">{locating ? "Localizando…" : "Localizar"}</span>
          </Button>
        </div>}

        {(loading || (showPlaces && places.loading)) && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 rounded-full bg-card/95 border border-border px-3 py-1.5 text-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" /> {showPlaces ? "Buscando pontos de força…" : "Buscando encruzilhadas…"}
          </div>
        )}
      </div>

      {/* List */}
      <section className={`px-4 pt-4 ${splashOut ? "" : "invisible"}`}>
        {!center ? (
          <HowItWorks />
        ) : (
          <>
        <div role="group" aria-label="O que procurar" className="mb-3 flex rounded-xl bg-secondary/60 p-1">
          {MODES.map((m) => (
            <Button
              key={m.value} type="button" variant="ghost" aria-pressed={mode === m.value} onClick={() => changeMode(m.value)}
              className={`h-10 flex-1 rounded-lg text-sm ${mode === m.value ? "bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground" : "text-muted-foreground"}`}
            >
              {m.label}
            </Button>
          ))}
        </div>
        <p className="mb-3 flex items-start gap-1.5 text-xs text-muted-foreground">
          <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{describeOrigin(center.origin)}</span>
        </p>
        {showPlaces ? (
          <PlacesSection
            all={nearPlaces} visible={visiblePlaces}
            kind={placeKind} onKind={setPlaceKind}
            radius={placeRadius} onRadius={setPlaceRadius}
            loading={places.loading} problem={places.problem} onRetry={places.retry}
            onSelect={setSelected}
          />
        ) : (
          <>
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl text-gold">Encruzilhadas próximas</h2>
          <span className="text-xs text-muted-foreground">
            {loading && crossings.length > 0
              ? "Atualizando…"
              : visible.length === crossings.length
                ? `${visible.length} ${visible.length === 1 ? "ponto" : "pontos"}`
                : `${visible.length} de ${crossings.length} pontos`}
          </span>
        </div>

        {/* In a city the 200 nearest fit in a small circle: say so, or a wider radius looks broken. */}
        {shown && crossings.length >= FINAL_LIMIT && reach < shown.radius * 0.95 && (
          <p className="mt-1 text-xs text-muted-foreground">
            Mostrando as {FINAL_LIMIT} mais próximas, todas em até {formatDistance(reach)}.
          </p>
        )}

        {searchProblem && (
          <div role="status" className="mt-3 rounded-xl border border-border bg-card p-3">
            <p className="text-sm text-muted-foreground">{searchProblem}</p>
            <Button variant="outline" className="mt-2" disabled={loading} onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}

        {/* Filtros ficam aqui, logo abaixo do título, em vez de flutuar sobre o mapa */}
        {center && (
          <Button
            onClick={() => setFiltersOpen((v) => !v)}
            aria-label="Filtros"
            aria-expanded={filtersOpen}
            title="Filtros"
            variant="outline"
            className="mt-3 h-10 rounded-full px-4 gap-2 border-gold/40 text-foreground hover:border-gold/60"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="text-xs font-medium">Filtros</span>
            {activeFilters > 0 && (
              <span className="grid place-items-center h-5 min-w-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-semibold">
                {activeFilters}
              </span>
            )}
          </Button>
        )}

        {filtersOpen && (
          <div className="mt-3 rounded-xl border border-border bg-card/60 p-3 animate-in fade-in slide-in-from-top-2">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Tipo de encruzilhada</div>
            <div className="flex flex-wrap gap-2 mb-3">
              {TYPE_OPTIONS.map((t) => {
                const on = activeTypes.has(t.value);
                return (
                  <Button variant="outline" size="sm"
                    key={t.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleType(t.value)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition ${on ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
                  >
                    {t.label} <span className="opacity-70">({typeCounts[t.value]})</span>
                  </Button>
                );
              })}
            </div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">Raio de busca</div>
            <div className="flex gap-2 mb-3">
              {RADIUS_OPTIONS.map((o) => (
                <Button variant="outline" size="sm"
                  key={o.value}
                  type="button"
                  aria-pressed={radius === o.value}
                  onClick={() => changeRadius(o.value)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition ${radius === o.value ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
                >
                  {o.label}
                </Button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={onlyIsolated} onChange={(e) => setOnlyIsolated(e.target.checked)} className="accent-[var(--primary)]" />
              Apenas locais com pouca movimentação
            </label>
            {activeFilters > 0 && (
              <Button variant="outline" size="sm" type="button" onClick={clearFilters} className="mt-3 text-xs text-muted-foreground underline underline-offset-2">
                Limpar
              </Button>
            )}
          </div>
        )}

        <div className="divider-gold my-3" />

        <Button
          onClick={() => { if (center) void search(center, radius, true); }}
          disabled={loading || !center}
          className="w-full mb-3 h-14 text-base font-semibold tracking-wide uppercase bg-brand hover:bg-brand/90 text-brand-foreground shadow-altar"
        >
          {loading ? (
            <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Procurando…</>
          ) : (
            <><MapPin className="h-5 w-5 mr-2" /> Procurar Encruza</>
          )}
        </Button>

        {visible.length === 0 && !loading && !searchProblem && (
          <p className="text-sm text-muted-foreground py-8 text-center">
            {center
              ? "Ajuste os filtros ou amplie o raio para encontrar mais encruzilhadas."
              : "Informe sua localização para ver as encruzilhadas perto de você."}
          </p>
        )}

        <ul ref={listRef} aria-busy={loading} className={`flex flex-col gap-2 scroll-mt-4 transition-opacity ${loading && shown && shown.radius !== radius ? "opacity-50" : ""}`}>
          {visible.slice(0, pageSize).map((c) => (
            <li key={c.id}>
              <button
                onClick={() => setSelected(c)}
                className="w-full text-left rounded-xl border border-border bg-card hover:border-gold/40 hover:bg-card/80 transition p-3 flex items-center gap-3"
              >
                <div className={`h-10 w-10 grid place-items-center rounded-full border ${c.type === "cruz" ? "border-gold/50 bg-gold/10 text-gold" : c.type === "t" ? "border-destructive/60 bg-destructive/10 text-destructive" : "border-warning/60 bg-warning/10 text-warning"}`}>
                  <CrossIcon type={c.type} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{crossingTitle(c)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {TYPE_SHORT[c.type]}
                    {c.isolated && " · pouca movimentação"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-display text-gold">
                    {c.distanceMeters != null ? formatDistance(c.distanceMeters) : "—"}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
        {visible.length > pageSize && (
          <Button variant="outline" onClick={() => setPageSize((n) => n + 50)} className="w-full mt-3">
            Mostrar mais ({visible.length - pageSize} restantes)
          </Button>
        )}
          </>
        )}
                </>
        )}
      </section>

      {selected && <Suspense fallback={null}><PlaceSheet crossing={selected} onClose={() => setSelected(null)} /></Suspense>}
    </AppShell>
  );
}

function CrossIcon({ type }: { type: CrossingType }) {
  if (type === "cruz") {
    return (
      <svg viewBox="0 0 16 16" className="h-5 w-5"><path d="M7 1h2v6h6v2H9v6H7V9H1V7h6z" fill="currentColor" /></svg>
    );
  }
  if (type === "t") {
    return (
      <svg viewBox="0 0 16 16" className="h-5 w-5"><path d="M2 7h12v2H9v6H7V9H2z" fill="currentColor" /></svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-5 w-5"><path d="M8 1 14 5v6L8 15 2 11V5z M8 4 5 6v4l3 2 3-2V6z" fill="currentColor" /></svg>
  );
}
