import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadGoogleMaps } from "@/lib/google-maps";
import { headingTo } from "@/lib/geo";
import { streetViewEmbedUrl } from "@/lib/street-view";

const NO_IMAGE = "none";

/**
 * Embedded Street View, which is free. The nearest photo is looked up first (also free) so it opens
 * facing the crossing and says when there is no imagery. If the lookup fails, Google picks the photo.
 * Never use StreetViewPanorama here: it is billed for every crossing opened.
 */
export function StreetViewPanel({ lat, lng }: { lat: number; lng: number }) {
  const key = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
  /** null while looking for the photo. */
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    setSrc(null);
    setLoaded(false);
    const show = (value: string) => {
      if (!cancelled) setSrc(value);
    };

    loadGoogleMaps()
      .then((g) => {
        if (cancelled) return;
        new g.maps.StreetViewService().getPanorama(
          { location: { lat, lng }, radius: 60, source: g.maps.StreetViewSource?.OUTDOOR },
          (data: any, status: string) => {
            if (status === g.maps.StreetViewStatus.ZERO_RESULTS) return show(NO_IMAGE);
            const at = data?.location?.latLng;
            const pano = data?.location?.pano;
            if (status !== g.maps.StreetViewStatus.OK || !at || !pano)
              return show(streetViewEmbedUrl(key, { lat, lng }));
            const heading = headingTo({ lat: at.lat(), lng: at.lng() }, { lat, lng });
            show(streetViewEmbedUrl(key, { lat, lng }, { pano, heading }));
          },
        );
      })
      .catch(() => show(streetViewEmbedUrl(key, { lat, lng })));

    return () => {
      cancelled = true;
    };
  }, [key, lat, lng]);

  if (!key) {
    return (
      <div className="grid place-items-center h-full text-xs text-muted-foreground">
        Street View indisponível
      </div>
    );
  }
  if (src === NO_IMAGE) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-graphite px-6 text-center text-xs text-muted-foreground">
        Não há imagem do Street View perto deste ponto.
      </div>
    );
  }

  return (
    <>
      {src && (
        <iframe
          key={src}
          title="Street View"
          src={src}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 w-full h-full"
          referrerPolicy="no-referrer-when-downgrade"
          allow="accelerometer; gyroscope"
        />
      )}
      {!loaded && (
        <div className="absolute inset-0 grid place-items-center bg-graphite/80 pointer-events-none">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando Street View…
          </div>
        </div>
      )}
    </>
  );
}
