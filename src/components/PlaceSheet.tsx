import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { reverseGeocode } from "@/lib/geocode.functions";
import { crossingTitle, formatDistance, formatWalkTime, TRAFFIC_LABEL, TYPE_LABEL, type Crossing, type Traffic } from "@/lib/crossings";
import { supabase } from "@/integrations/supabase/client";
import { RatingSection } from "@/components/RatingSection";
import { Heart, Loader2, Navigation, Share2, MapPin } from "lucide-react";
import { toast } from "sonner";

const TRAFFIC_CLASS: Record<Traffic, string> = {
  baixa: "text-success",
  media: "text-warning",
  alta: "text-destructive",
};

interface Props {
  crossing: Crossing | null;
  onClose: () => void;
  onFavoriteChange?: () => void;
}

export function PlaceSheet({ crossing, onClose, onFavoriteChange }: Props) {
  const reverse = useServerFn(reverseGeocode);
  const [address, setAddress] = useState<string | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [areaLoading, setAreaLoading] = useState(false);
  const [favId, setFavId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [svReady, setSvReady] = useState(false);

  useEffect(() => {
    setAddress(null);
    setArea(null);
    setFavId(null);
    setSvReady(false);
    if (!crossing) return;
    // `cancelled` guards against late answers: without it, the reply for a crossing opened
    // earlier could overwrite the one on screen (showing another street's address).
    let cancelled = false;
    setAreaLoading(true);
    reverse({ data: { lat: crossing.lat, lng: crossing.lng } })
      .then((r) => {
        if (cancelled) return;
        setAddress(r.address);
        setArea(r.area);
      })
      .catch(() => {})
      .finally(() => !cancelled && setAreaLoading(false));
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return;
      supabase
        .from("favorites")
        .select("id")
        .eq("user_id", data.user.id)
        .eq("osm_node_id", crossing.id)
        .maybeSingle()
        .then(({ data: f }) => !cancelled && setFavId(f?.id ?? null));
    });
    return () => {
      cancelled = true;
    };
  }, [crossing, reverse]);

  if (!crossing) return null;

  const streetViewKey = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
  const streetViewSrc = streetViewKey
    ? `https://www.google.com/maps/embed/v1/streetview?key=${streetViewKey}&location=${crossing.lat},${crossing.lng}&heading=0&pitch=0&fov=90`
    : null;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&destination=${crossing.lat},${crossing.lng}&travelmode=walking`;

  async function toggleFavorite() {
    if (!crossing) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        toast.error("Entre para salvar favoritos", { description: "Toque em Perfil para entrar." });
        return;
      }
      if (favId) {
        await supabase.from("favorites").delete().eq("id", favId);
        setFavId(null);
        toast.success("Removido dos favoritos");
      } else {
        const { data, error } = await supabase
          .from("favorites")
          .insert({
            user_id: u.user.id,
            osm_node_id: crossing.id,
            name: crossingTitle(crossing),
            address: area ?? address,
            crossing_type: crossing.type,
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
    const text = `${crossingTitle(crossing)} — Sua Encruza`;
    if (navigator.share) {
      try { await navigator.share({ title: text, text, url }); } catch {}
    } else {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado");
    }
  }

  return (
    <Sheet open={!!crossing} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="bg-card border-border max-h-[88dvh] overflow-y-auto p-0 rounded-t-2xl">
        <SheetHeader className="px-5 pt-5 pb-3 text-left">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-[11px] font-medium text-gold">
              {TYPE_LABEL[crossing.type]}
            </span>
            {crossing.isolated && (
              <span className="inline-flex items-center rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-muted-foreground">
                Pouca movimentação
              </span>
            )}
          </div>
          <SheetTitle className="font-display text-2xl text-foreground leading-tight">
            {crossingTitle(crossing)}
          </SheetTitle>
          <p className="text-sm text-muted-foreground flex items-start gap-1.5">
            <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-gold" />
            <span>{area ?? (areaLoading ? "Buscando região…" : "Região não identificada")}</span>
          </p>
          <p className="text-[11px] text-muted-foreground pl-5">
            Ponto exato: {crossing.lat.toFixed(5)}, {crossing.lng.toFixed(5)}
          </p>
        </SheetHeader>

        <div className="px-5 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-secondary/60 border border-border p-3">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Distância</div>
            <div className="font-display text-lg text-gold">
              {crossing.distanceMeters != null ? formatDistance(crossing.distanceMeters) : "—"}
            </div>
          </div>
          <div className="rounded-lg bg-secondary/60 border border-border p-3">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Tempo a pé</div>
            <div className="font-display text-lg text-gold">
              {crossing.distanceMeters != null ? formatWalkTime(crossing.distanceMeters) : "—"}
            </div>
          </div>
        </div>

        {crossing.traffic && (
          <div className="px-5 mt-4">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Movimento estimado</div>
            <div className="text-sm">
              <span className={`font-medium ${TRAFFIC_CLASS[crossing.traffic]}`}>{TRAFFIC_LABEL[crossing.traffic]}</span>
              {crossing.busyNearMeters != null && (
                <span className="text-muted-foreground"> · via movimentada a ~{crossing.busyNearMeters} m</span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Estimativa pelo tipo das vias no mapa; não é contagem real de tráfego.
            </p>
            {crossing.traffic === "baixa" && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Lugares com pouco movimento podem ser isolados: prefira ir acompanhado e evite a noite.
              </p>
            )}
          </div>
        )}

        {crossing.streets.length > 0 && (
          <div className="px-5 mt-4">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">Vias que se cruzam</div>
            <div className="flex flex-wrap gap-1.5">
              {crossing.streets.map((s) => (
                <span key={s} className="text-xs rounded-md border border-border bg-secondary px-2 py-1">{s}</span>
              ))}
            </div>
          </div>
        )}

        <div className="px-5 mt-4">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-2">Street View</div>
          <div className="relative aspect-video rounded-lg overflow-hidden border border-border bg-graphite">
            {streetViewSrc ? (
              <>
                <iframe
                  key={`${crossing.lat},${crossing.lng}`}
                  title="Street View"
                  src={streetViewSrc}
                  className="w-full h-full"
                  referrerPolicy="no-referrer-when-downgrade"
                  allow="accelerometer; gyroscope"
                  onLoad={() => setTimeout(() => setSvReady(true), 1200)}
                />
                {!svReady && (
                  <div className="absolute inset-0 grid place-items-center bg-graphite/80 pointer-events-none">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Carregando Street View…
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="grid place-items-center h-full text-xs text-muted-foreground">Street View indisponível</div>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5">
            A imagem é a mais próxima disponível; o número de rua que o Street View exibe é aproximado. O ponto exato é o do mapa.
          </p>
        </div>

        <RatingSection osmNodeId={crossing.id} />

        <div className="px-5 pt-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] flex flex-col gap-2">
          <a href={routeUrl} target="_blank" rel="noopener noreferrer" className="w-full">
            <Button className="w-full bg-gradient-gold text-gold-foreground hover:opacity-90 h-12 font-medium">
              <Navigation className="h-4 w-4 mr-2" /> Abrir rota no Google Maps
            </Button>
          </a>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={toggleFavorite} disabled={busy} className="h-11 border-border">
              <Heart className={`h-4 w-4 mr-2 ${favId ? "fill-current text-gold" : ""}`} />
              {favId ? "Salvo" : "Favoritar"}
            </Button>
            <Button variant="outline" onClick={share} className="h-11 border-border">
              <Share2 className="h-4 w-4 mr-2" /> Compartilhar
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
