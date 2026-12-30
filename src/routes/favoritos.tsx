import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell, ScreenHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { haversine, TYPE_SHORT } from "@/lib/crossings";
import { isPlace, isPlaceKind, PLACE_INFO, type Spot } from "@/lib/places";
import { PlaceBadge } from "@/components/PlaceIcon";
import { loadCenter } from "@/lib/last-center";
import { getMapSession } from "@/lib/map-session";
import { makeTapGuard } from "@/lib/tap-guard";
import { toastRemoved } from "@/lib/undo-toast";
import { restoreFavorite } from "@/lib/favorite-restore";
import { favoriteCrossing, favoritePlace } from "@/lib/favorite-crossing";
import { crossingsFromCopy } from "@/lib/crossing-tiles";
import { findCrossings } from "@/lib/crossings.functions";
import { Trash2, Navigation, Heart, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { LoadingLogo } from "@/components/LoadingLogo";
import { confirmFavoriteRemoval } from "@/lib/favorite-removal";

const PlaceSheet = lazy(() => import("@/components/PlaceSheet").then((module) => ({ default: module.PlaceSheet })));

interface FavRow {
  id: string;
  osm_node_id: number | null;
  name: string | null;
  address: string | null;
  crossing_type: string;
  latitude: number;
  longitude: number;
  created_at: string;
}

export const Route = createFileRoute("/favoritos")({
  head: () => ({
    meta: [
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
      { property: "og:description", content: "Sua lista pessoal de encruzilhadas e pontos de força salvos." },
      { property: "og:title", content: "Favoritos — Sua Encruza" },
      { title: "Favoritos — Sua Encruza" },
      { name: "description", content: "Sua lista pessoal de encruzilhadas e pontos de força salvos." },
    ],
  }),
  component: FavoritesPage,
});

function FavoritesPage() {
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [items, setItems] = useState<FavRow[] | null>(null);
  const [removing, setRemoving] = useState<string[]>([]);
  const [selected, setSelected] = useState<FavRow | null>(null);
  const [crossing, setCrossing] = useState<Spot | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const find = useServerFn(findCrossings);
  const tapGuard = useRef(makeTapGuard());
  // Distance from the last known place (GPS or searched). Without one the sheet hides both cards.
  const opened = useMemo(() => {
    if (!crossing) return null;
    const from = getMapSession()?.center ?? loadCenter(window.localStorage);
    return from ? { ...crossing, distanceMeters: haversine(from, crossing) } : crossing;
  }, [crossing]);

  useEffect(() => {
    if (!selected || selected.osm_node_id == null || isPlaceKind(selected.crossing_type)) return;
    let cancelled = false;
    const point = { lat: selected.latitude, lng: selected.longitude };
    (async () => {
      const copy = await crossingsFromCopy(point, 500).catch(() => null);
      if (cancelled) return;
      if (copy?.some((c) => c.id === selected.osm_node_id)) {
        setCrossing(favoriteCrossing(selected, copy));
        return;
      }
      const result = await find({ data: { ...point, radius: 500 } });
      if (!cancelled && result.ok) setCrossing(favoriteCrossing(selected, result.crossings));
    })()
      .catch(() => { /* The saved place remains usable when the map provider fails. */ });
    return () => { cancelled = true; };
  }, [selected, find]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      // saved session (instant) instead of a network round trip
      const { data: sess } = await supabase.auth.getSession();
      if (!active) return;
      setAuthed(!!sess.session?.user);
      if (!sess.session?.user) return;
      const { data } = await supabase
        .from("favorites")
        .select("id, osm_node_id, name, address, crossing_type, latitude, longitude, created_at")
        .order("created_at", { ascending: false });
      if (active) setItems((data ?? []) as FavRow[]);
    };
    load();
    const sub = supabase.auth.onAuthStateChange(() => load());
    return () => { active = false; sub.data.subscription.unsubscribe(); };
  }, [refreshTick]);

  async function remove(id: string) {
    if (!tapGuard.current.start()) return;
    setRemoving((ids) => [...ids, id]);
    try {
      const removed = await confirmFavoriteRemoval(id, () => supabase.from("favorites").delete().eq("id", id).select("*"));
      setItems((it) => (it ?? []).filter((i) => i.id !== id));
      toastRemoved("Removido", async () => {
        await restoreFavorite(removed);
        setRefreshTick((value) => value + 1);
      });
    } catch {
      toast.error("Não foi possível remover o favorito. Tente novamente.");
    } finally {
      tapGuard.current.done();
      setRemoving((ids) => ids.filter((value) => value !== id));
    }
  }

  return (
    <AppShell>
      <ScreenHeader title="Favoritos" subtitle="Seus lugares salvos" />
      <div className="px-5 pt-4">
        {(authed === null || (authed && items === null)) && (
          <div className="py-16 grid place-items-center text-center">
            <LoadingLogo size={88} label="Carregando favoritos" />
            <p className="text-xs text-muted-foreground mt-3">Carregando seus favoritos…</p>
          </div>
        )}

        {authed === false && (
          <div className="rounded-2xl border border-border bg-card p-6 text-center">
            <div className="inline-flex"><Logo size={48} /></div>
            <h2 className="font-display text-xl text-gold mt-3">Entre para salvar favoritos</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Crie uma conta gratuita para guardar seus lugares e ter acesso em qualquer dispositivo.
            </p>
            <Button onClick={() => navigate({ to: "/auth" })} className="mt-4 bg-gradient-gold text-gold-foreground hover:opacity-90">
              Entrar ou cadastrar
            </Button>
          </div>
        )}

        {authed && items && items.length === 0 && (
          <div className="text-center py-16">
            <Heart className="h-8 w-8 text-gold/50 mx-auto" />
            <p className="text-sm text-muted-foreground mt-3">Ainda sem favoritos.</p>
            <Button variant="link" className="text-gold" onClick={() => navigate({ to: "/" })}>Explorar o mapa</Button>
          </div>
        )}

        {authed && items && items.length > 0 && (
          <ul className="flex flex-col gap-2 pb-4">
            {items.map((f) => {
              const t = f.crossing_type as keyof typeof TYPE_SHORT;
              const kind = isPlaceKind(f.crossing_type) ? f.crossing_type : null;
              const typeLabel = kind ? PLACE_INFO[kind].label : TYPE_SHORT[t];
              const routeUrl = `https://www.google.com/maps/dir/?api=1&destination=${f.latitude},${f.longitude}&travelmode=walking`;
              return (
                <li key={f.id} className="rounded-xl border border-border bg-card p-3">
                  <button type="button" aria-label={`Ver detalhes de ${f.name ?? f.address ?? typeLabel}`} onClick={() => { setCrossing(favoritePlace(f) ?? favoriteCrossing(f)); setSelected(f); }} className="flex w-full items-start gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {kind ? <PlaceBadge kind={kind} /> : (
                    <div className="h-10 w-10 grid place-items-center rounded-full border border-gold/40 bg-gold/10 text-gold text-xs font-display">
                      {t === "cruz" ? "✚" : t === "t" ? "T" : "✦"}
                    </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium line-clamp-2 break-words">{f.name ?? f.address ?? typeLabel}</div>
                      <div className="text-xs text-muted-foreground truncate">{typeLabel}</div>
                      {f.address && f.address !== f.name && (
                        <div className="text-xs text-muted-foreground truncate mt-0.5">{f.address}</div>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground mt-3" />
                  </button>
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <a href={routeUrl} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" variant="outline" className="w-full border-border">
                        <Navigation className="h-3.5 w-3.5 mr-1.5" /> Rota
                      </Button>
                    </a>
                    <Button size="sm" variant="outline" disabled={removing.includes(f.id)} onClick={() => remove(f.id)} className="border-border text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" /> {removing.includes(f.id) ? "Removendo…" : "Remover"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {selected && opened && <Suspense fallback={<div role="status" className="px-5 py-3 text-sm text-muted-foreground">Abrindo lugar…</div>}>
        <PlaceSheet crossing={opened} savedFavoriteId={selected.id} savedName={selected.name ?? selected.address ?? (isPlace(opened) ? undefined : TYPE_SHORT[opened.type])} onClose={() => { setSelected(null); setCrossing(null); }} onFavoriteRestored={() => setRefreshTick((value) => value + 1)} onFavoriteChange={() => { setSelected(null); setCrossing(null); setRefreshTick((value) => value + 1); }} />
      </Suspense>}
    </AppShell>
  );
}
