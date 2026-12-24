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
import { HowItWorks } from "@/components/HowItWorks";
import { GEO_ATTEMPTS, describeGeoProblem, requestPosition, type GeoProblem } from "@/lib/geolocate";
import { detectInAppBrowser } from "@/lib/inapp-browser";
import { SHARE_IMAGE } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findCrossings } from "@/lib/crossings.functions";
import { fetchCrossingsLocal } from "@/lib/crossings-local-cache";
import { formatDistance, formatFound, TYPE_SHORT, type Crossing, type CrossingType, crossingTitle } from "@/lib/crossings";
import { geocode, reverseGeocode } from "@/lib/geocode.functions";
import type { parseSearchCity } from "@/lib/geocode-utils";
import type { QuickCity } from "@/lib/quick-cities";
import { supabase } from "@/integrations/supabase/client";
import { recordSearch } from "@/lib/history";
import { loadCenter, saveCenter } from "@/lib/last-center";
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

  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  // Where the map opens while the GPS answers: the last position of this same person, never a guess.
  const [lastView, setLastView] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
  const [crossings, setCrossings] = useState<Crossing[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchProblem, setSearchProblem] = useState<string | null>(null);
  const [radius, setRadius] = useState<number>(DEFAULT_RADIUS);
  const [activeTypes, setActiveTypes] = useState<Set<CrossingType>>(new Set()); // empty = show every type
  const [onlyIsolated, setOnlyIsolated] = useState(false);
  const [selected, setSelected] = useState<Crossing | null>(null);
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [geoConsent, setGeoConsent] = useState<"pending" | "granted" | "denied">("pending");
  const [consentLoaded, setConsentLoaded] = useState(false);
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
        setCenter({ lat: p.coords.latitude, lng: p.coords.longitude });
        saveCenter(window.localStorage, { lat: p.coords.latitude, lng: p.coords.longitude });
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
      setCenter({ lat: urlSearch.lat, lng: urlSearch.lng });
      if (urlSearch.q) setQuery(urlSearch.q);
      return;
    }
    if (!consentLoaded) return;
    if (geoConsent === "granted") locate();
    else if (geoConsent === "denied") setCenter((c) => c ?? loadCenter(window.localStorage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSearch.lat, urlSearch.lng, consentLoaded]);

  const search = useCallback(async (c?: { lat: number; lng: number } | null, announce = false) => {
    const point = c ?? center;
    if (!point) return;
    // Several searches can overlap (each takes 5-13 s): only the newest may update the screen.
    const mine = latestSearch.current.next();
    const isLatest = () => latestSearch.current.isCurrent(mine);
    setLoading(true);
    setSearchProblem(null);
    setCrossings([]);
    setSelected(null);
    try {
      // 1) our server (cached, keeps the user's IP away from Overpass)
      const r = await find({ data: { lat: point.lat, lng: point.lng, radius } }).catch(
        (e: unknown) => ({ ok: false as const, reason: e instanceof Error ? e.message : "servidor indisponível" }),
      );
      let data: Crossing[];
      if (r.ok) {
        data = r.crossings;
        if (isLatest() && r.source === "stale-cache") {
          setSearchProblem("Mostrando dados salvos desta região. Não foi possível atualizá-los agora.");
        }
      } else {
        // 2) fallback: ask Overpass directly from the device (works even if the server is blocked).
        // The direct search also keeps a local copy: when Overpass is down, areas already
        // searched still show their last-known crossings instead of an error.
        console.warn("[crossings] servidor falhou, consultando direto:", r.reason);
        try {
          const direct = await fetchCrossingsLocal(point, radius, window.localStorage);
          data = direct.crossings;
          if (isLatest() && direct.source === "stale-cache") {
            setSearchProblem("Mostrando dados salvos desta região. Não foi possível atualizá-los agora.");
          }
        } catch (e2) {
          const direct = e2 instanceof Error ? e2.message : "falhou";
          throw new Error(`Servidor: ${r.reason} || Direto: ${direct}`);
        }
      }
      if (!isLatest()) return; // an older search finishing late
      setCrossings(data);
      // Count completed searches without delaying results or exposing the address/position.
      void (async () => {
        try {
          const cached = searchCity.current;
          const municipality = cached?.lat === point.lat && cached.lng === point.lng
            ? cached.municipality
            : (await reverse({ data: point })).municipality;
          if (!isLatest() || !municipality) return;
          searchCity.current = { ...point, municipality };
          window.__lovableEvents?.track?.("project.crossing_city_searched", {
            city: municipality.city,
            state: municipality.state,
            country: municipality.country,
          });
        } catch { /* Analytics must never interrupt a usable search. */ }
      })();
      if (data.length === 0) {
        toast.message("Nenhuma encruzilhada encontrada neste raio.");
      } else if (announce) {
        // The button was pressed: confirm it worked and bring the results into view.
        toast.success(formatFound(data.length, radius));
        requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
    } catch (e) {
      if (!isLatest()) return;
      console.warn("[crossings] consulta indisponível", e);
      setSearchProblem("A busca está temporariamente indisponível. Tente novamente em instantes.");
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [center, radius, find, reverse]);

  // Auto-search when center first set or radius changes
  useEffect(() => { if (center) search(center); }, [center, radius]);

  // Moves the map to a chosen place; the crossings search follows the new center.
  const goTo = (place: { lat: number; lng: number }, label: string, municipality: ReturnType<typeof parseSearchCity>) => {
    const point = { lat: place.lat, lng: place.lng };
    searchCity.current = municipality ? { ...point, municipality } : null;
    setCenter(point);
    saveCenter(window.localStorage, point);
    void recordSearch(supabase, { query: label, ...point });
  };

  const onSearchAddress = async () => {
    const text = query.trim();
    if (!text) return;
    warmMap();
    const mine = latestAddress.current.next();
    const isLatest = () => latestAddress.current.isCurrent(mine);
    setLoading(true);
    try {
      const r = await geo({ data: { q: text } });
      if (!isLatest()) return; // another place was chosen meanwhile
      if (r.status === "unavailable") toast.error("Busca indisponível, tente de novo");
      else if (r.lat == null || r.lng == null) toast.error("Endereço não encontrado");
      else goTo({ lat: r.lat, lng: r.lng }, r.formatted ?? text, r.municipality);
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
  const typeCounts = useMemo(() => countByType(crossings, onlyIsolated), [crossings, onlyIsolated]);

  const geoMessage = geoProblem ? describeGeoProblem(geoProblem, inApp) : null;

  // How many filters differ from the defaults (shown on the Filtros button).
  const activeFilters = activeFilterCount({ types: activeTypes, onlyIsolated }, radius, DEFAULT_RADIUS);

  // The list shows 50 at a time (the counter above counts all of them).
  const [shown, setShown] = useState(50);
  useEffect(() => setShown(50), [crossings, activeTypes, onlyIsolated]);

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
            crossings={visible}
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

        {loading && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 rounded-full bg-card/95 border border-border px-3 py-1.5 text-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" /> Buscando encruzilhadas…
          </div>
        )}
      </div>

      {/* List */}
      <section className={`px-4 pt-4 ${splashOut ? "" : "invisible"}`}>
        {!center ? (
          <HowItWorks />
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

        {searchProblem && (
          <div role="status" className="mt-3 rounded-xl border border-border bg-card p-3">
            <p className="text-sm text-muted-foreground">{searchProblem}</p>
            <Button variant="outline" className="mt-2" disabled={loading} onClick={() => void search(center, true)}>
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
              {activeTypes.size > 0 && (
                <Button variant="outline" size="sm" type="button" onClick={() => setActiveTypes(new Set())} className="text-xs px-2 py-1.5 text-muted-foreground underline underline-offset-2">
                  Limpar
                </Button>
              )}
            </div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">Raio de busca</div>
            <div className="flex gap-2 mb-3">
              {RADIUS_OPTIONS.map((o) => (
                <Button variant="outline" size="sm"
                  key={o.value}
                  onClick={() => setRadius(o.value)}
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
          </div>
        )}

        <div className="divider-gold my-3" />

        <Button
          onClick={() => search(undefined, true)}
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

        <ul ref={listRef} aria-busy={loading} className={`flex flex-col gap-2 scroll-mt-4 transition-opacity ${loading && crossings.length > 0 ? "opacity-50" : ""}`}>
          {visible.slice(0, shown).map((c) => (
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
        {visible.length > shown && (
          <Button variant="outline" onClick={() => setShown((n) => n + 50)} className="w-full mt-3">
            Mostrar mais ({visible.length - shown} restantes)
          </Button>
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
