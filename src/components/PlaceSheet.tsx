import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { reverseGeocode } from "@/lib/geocode.functions";
import { crossingTitle, formatDistance, formatWalkTime, TRAFFIC_LABEL, TYPE_LABEL, type Traffic } from "@/lib/crossings";
import { ACCESS_NOTE, CEMETERY_NOTICE, cemeteryCare, directionsUrl, isPlace, placeName, PLACE_INFO, placeTitle, QUARRY_NOTICE, QUARRY_UNKNOWN, WALK_MAX_M, type Spot } from "@/lib/places";
import { PlaceIcon, placeColor } from "@/components/PlaceIcon";
import { supabase } from "@/integrations/supabase/client";
import { RatingSection } from "@/components/RatingSection";
import { StreetViewPanel } from "@/components/StreetViewPanel";
import { resolveArea } from "@/lib/area-cache";
import { Heart, Navigation, Share2, MapPin, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { confirmFavoriteRemoval } from "@/lib/favorite-removal";
import { toastRemoved } from "@/lib/undo-toast";
import { restoreFavorite } from "@/lib/favorite-restore";
import { saveLoginReturn, tabStorage } from "@/lib/login-return";
import { getMapSession } from "@/lib/map-session";
import { onSheetEntry, useBackClose } from "@/hooks/use-back-close";

const TRAFFIC_CLASS: Record<Traffic, string> = {
  baixa: "text-success-fg",
  media: "text-warning-fg",
  alta: "text-danger-fg",
};

interface Props {
  crossing: Spot | null;
  onClose: () => void;
  onFavoriteChange?: () => void;
  /** "Desfazer" put a removed favorite back. */
  onFavoriteRestored?: () => void;
  savedFavoriteId?: string;
  savedName?: string;
}

export function PlaceSheet({ crossing, onClose, onFavoriteChange, onFavoriteRestored, savedFavoriteId, savedName }: Props) {
  const reverse = useServerFn(reverseGeocode);
  const [address, setAddress] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [areaLoading, setAreaLoading] = useState(false);
  const [areaTry, setAreaTry] = useState(0); // bumped by "Tentar de novo"
  const [favId, setFavId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useBackClose(onClose);
  const openId = useRef<number | null>(null);
  useEffect(() => {
    openId.current = crossing?.id ?? null;
    return () => { openId.current = null; };
  }, [crossing]);

  useEffect(() => {
    setAddress(null);
    setArea(null);
    setFavId(savedFavoriteId ?? null);
    if (!crossing) return;
    // `cancelled` guards against late answers: without it, the reply for a crossing opened
    // earlier could overwrite the one on screen (showing another street's address).
    let cancelled = false;
    setAreaLoading(true);
    // The geocoder sometimes answers nothing for a moment: ask again once, and remember the answer.
    resolveArea(
      crossing.lat,
      crossing.lng,
      async () => {
        const r = await reverse({ data: { lat: crossing.lat, lng: crossing.lng } });
        if (!cancelled) setAddress(r.address);
        return r.area;
      },
      { retries: areaTry > 0 ? 2 : 1, isCancelled: () => cancelled },
    )
      .then((a) => !cancelled && setArea(a))
      .finally(() => !cancelled && setAreaLoading(false));
    if (!savedFavoriteId) supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (cancelled || !user) return;
      supabase
        .from("favorites")
        .select("id")
        .eq("user_id", user.id)
        .eq("osm_node_id", crossing.id)
        .maybeSingle()
        .then(({ data: f }) => !cancelled && setFavId(f?.id ?? null));
    });
    return () => {
      cancelled = true;
    };
  }, [crossing, reverse, areaTry, savedFavoriteId]);

  if (!crossing) return null;

  const place = isPlace(crossing) ? crossing : null;
  const junction = isPlace(crossing) ? null : crossing;
  const info = place && PLACE_INFO[place.kind];
  const title = isPlace(crossing) ? placeTitle(crossing, area) : crossingTitle(crossing);
  // Saved and shared without the district: the address goes along with it.
  const plainTitle = place ? placeName(place) : title;
  const cemetery = place?.kind === "cemiterio";
  const quarry = place?.kind === "pedreira";
  const walkable = !place || crossing.distanceMeters == null || crossing.distanceMeters <= WALK_MAX_M;
  // The distance on screen starts at the searched place, unless the position came from the GPS.
  const fromGps = getMapSession()?.center?.origin?.from === "gps";
  const routeUrl = directionsUrl(crossing, fromGps ? crossing.distanceMeters : undefined);

  /** Signing in leaves this screen: remember the crossing, so it opens again afterwards. */
  function goToLogin() {
    if (!crossing) return;
    saveLoginReturn(tabStorage(), { crossing, center: getMapSession()?.center ?? null });
    void navigate({ to: "/auth", replace: onSheetEntry() });
  }

  async function toggleFavorite() {
    if (!crossing) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        toast.error("Entre para salvar favoritos", { action: { label: "Entrar", onClick: goToLogin } });
        return;
      }
      if (favId) {
        const removed = await confirmFavoriteRemoval(favId, () => supabase.from("favorites").delete().eq("id", favId).select("*"));
        setFavId(null);
        toastRemoved("Removido dos favoritos", async () => {
          await restoreFavorite(removed);
          if (openId.current === removed.osm_node_id) setFavId(removed.id);
          onFavoriteRestored?.();
        });
      } else {
        const { data, error } = await supabase
          .from("favorites")
          .insert({
            user_id: u.user.id,
            osm_node_id: crossing.id,
            name: plainTitle,
            address: area ?? address,
            crossing_type: isPlace(crossing) ? crossing.kind : crossing.type,
            latitude: crossing.lat,
            longitude: crossing.lng,
          })
          .select("id")
          .single();
        if (error) throw error;
        setFavId(data.id);
        toast.success("Salvo nos favoritos");
      }
      onFavoriteChange?.();
    } catch (e) {
      toast.error("Não foi possível atualizar favoritos");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!crossing) return;
    const url = `https://www.google.com/maps?q=${crossing.lat},${crossing.lng}`;
    const text = `${plainTitle} — Sua Encruza`;
    if (navigator.share) {
      try { await navigator.share({ title: text, text, url }); } catch {}
    } else {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado");
    }
  }

  return (
    <Sheet open={!!crossing} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="bg-card border-border max-h-[88dvh] overflow-y-auto p-0 rounded-t-2xl mx-auto max-w-md sm:border-x">
        <SheetHeader className="px-5 pt-5 pb-3 text-left">
          <div className="flex items-center gap-2">
            {place && info ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium" style={{ color: placeColor(place.kind), borderColor: "color-mix(in oklab, currentColor 35%, transparent)" }}>
                <PlaceIcon kind={place.kind} size={15} /> {info.label}
              </span>
            ) : junction && (
            <span className="inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-medium text-gold">
              {TYPE_LABEL[junction.type]}
            </span>
            )}
            {junction?.isolated && (
              <span className="inline-flex items-center rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-muted-foreground">
                Pouca movimentação
              </span>
            )}
          </div>
          <SheetTitle className="font-display text-2xl text-foreground leading-tight">
            {place || junction?.streets.length ? title : savedName ?? title}
          </SheetTitle>
          <SheetDescription className="flex items-start gap-1.5">
            <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-gold" />
            <span>
              {area ?? (areaLoading ? "Buscando região…" : "Região não identificada")}
              {!area && !areaLoading && (
                <Button variant="link" size="sm" type="button" onClick={() => setAreaTry((n) => n + 1)} className="ml-2 underline underline-offset-2 text-foreground">
                  Tentar de novo
                </Button>
              )}
            </span>
          </SheetDescription>
          <p className="text-[11px] text-muted-foreground pl-5">
            Ponto exato: {crossing.lat.toFixed(5)}, {crossing.lng.toFixed(5)}
          </p>
        </SheetHeader>

        {crossing.distanceMeters != null && (
          <div className={`px-5 grid gap-3 text-sm ${walkable ? "grid-cols-2" : "grid-cols-1"}`}>
            <div className="rounded-lg bg-secondary/60 border border-border p-3">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Distância em linha reta</div>
              <div className="font-display text-lg text-gold">{formatDistance(crossing.distanceMeters)}</div>
            </div>
            {walkable && (
            <div className="rounded-lg bg-secondary/60 border border-border p-3">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Tempo a pé (estimativa)</div>
              <div className="font-display text-lg text-gold">{formatWalkTime(crossing.distanceMeters)}</div>
            </div>
            )}
          </div>
        )}

        {info && (
          <div className="px-5 mt-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Ligação mais comum</div>
              <div className="text-xs text-muted-foreground">Pode variar conforme a tradição.</div>
            </div>
            <div className="font-display text-xl text-right">{info.orixa}</div>
          </div>
        )}

        {junction && (junction.traffic || savedFavoriteId) && (
          <div className="px-5 mt-4">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Movimento estimado</div>
            <div className="text-sm">
              {junction.traffic ? <span className={`font-medium ${TRAFFIC_CLASS[junction.traffic]}`}>{TRAFFIC_LABEL[junction.traffic]}</span> : <span className="text-muted-foreground">Não disponível no momento</span>}
            </div>
          </div>
        )}

        {cemetery && (
          <p role="note" className="mx-5 mt-4 rounded-lg border border-border bg-secondary/60 p-3 text-sm">{CEMETERY_NOTICE}</p>
        )}
        {quarry && (
          <p role="note" className="mx-5 mt-4 rounded-lg border border-border bg-secondary/60 p-3 text-sm">
            {QUARRY_NOTICE}{!place?.name && ` ${QUARRY_UNKNOWN}`}
          </p>
        )}

        <div className="px-5 mt-3 grid grid-cols-3 gap-2" aria-label={place ? "Ações do lugar" : "Ações da encruzilhada"}>
          <a href={routeUrl} target="_blank" rel="noopener noreferrer" className="min-w-0" aria-label="Abrir rota no Google Maps" title="Abrir rota no Google Maps"
            onClick={(event) => {
              if (event.defaultPrevented || place) return; // this event counts crossings only
              try {
                window.__lovableEvents?.track?.("project.crossing_route_opened", {});
              } catch { /* Measurement must never prevent opening Google Maps. */ }
            }}
          >
            <Button className="w-full min-w-0 flex-col gap-1 bg-gradient-gold text-gold-foreground hover:opacity-90 h-14 px-1 text-[11px] font-medium">
              <Navigation className="h-4 w-4" /> Como chegar
            </Button>
          </a>
            <Button variant="outline" onClick={toggleFavorite} disabled={busy} className="h-14 min-w-0 flex-col gap-1 border-border px-1 text-[11px]">
              <Heart className={`h-4 w-4 ${favId ? "fill-current text-gold" : ""}`} />
              {favId ? "Salvo" : "Favoritar"}
            </Button>
            <Button variant="outline" onClick={share} className="h-14 min-w-0 flex-col gap-1 border-border px-1 text-[11px]">
              <Share2 className="h-4 w-4" /> Compartilhar
            </Button>
        </div>

        {info && (
          <div className="px-5 mt-4">
            <h3 className="font-display text-lg text-gold">{cemetery ? "Antes de ir ao cemitério" : "Cuidados no local"}</h3>
            <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              {(cemetery ? cemeteryCare(place?.hours) : quarry ? info.care : [...info.care, ACCESS_NOTE]).map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}

        {junction && junction.streets.length > 0 && (
          <details key={`streets-${crossing.id}`} className="group mx-5 mt-4 rounded-lg border border-border bg-secondary/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-xs font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
              Vias que se cruzam ({junction.streets.length})
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="flex flex-wrap gap-1.5 px-3 pb-3">
              {junction.streets.map((s) => (
                <span key={s} className="text-xs rounded-md border border-border bg-secondary px-2 py-1">{s}</span>
              ))}
            </div>
          </details>
        )}

        {junction && <div className="px-5 mt-4">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">Street View</div>
          <div className="relative aspect-video rounded-lg overflow-hidden border border-border bg-graphite">
            <StreetViewPanel lat={crossing.lat} lng={crossing.lng} />
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5">
            A imagem é a foto mais próxima disponível, virada para a esquina. O número da rua mostrado nela é aproximado; o ponto exato é o do mapa.
          </p>
        </div>}

        {crossing.id > 0 ? <RatingSection key={crossing.id} osmNodeId={crossing.id} onLogin={goToLogin} /> : <p className="mx-5 mt-5 text-xs text-muted-foreground">Comentários indisponíveis para este favorito antigo. Encontre este local no mapa para salvá-lo novamente.</p>}

        <div className="pb-[max(env(safe-area-inset-bottom),1.25rem)]" />
      </SheetContent>
    </Sheet>
  );
}
