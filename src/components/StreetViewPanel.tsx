import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadGoogleMaps } from "@/lib/google-maps";
import { headingTo } from "@/lib/geo";

type State = "loading" | "ready" | "none" | "fallback";

/**
 * Street View built with the Maps JavaScript API instead of the embedded page. Two reasons:
 *  - it does NOT print the nearest photo's street number ("145 R. Henrique Coppi"), which
 *    never matched the crossing and confused people;
 *  - it knows when there is no imagery, instead of staying blank.
 * It looks towards the crossing. If anything fails it falls back to the embedded page.
 */
export function StreetViewPanel({ lat, lng, fallbackSrc }: { lat: number; lng: number; fallbackSrc: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>("loading");
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let panorama: any = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState("loading");
    setSettled(false);

    loadGoogleMaps()
      .then((g) => {
        if (cancelled || !ref.current) return;
        const service = new g.maps.StreetViewService();
        service.getPanorama(
          { location: { lat, lng }, radius: 60, source: g.maps.StreetViewSource?.OUTDOOR },
          (data: any, status: string) => {
            if (cancelled || !ref.current) return;
            if (status !== g.maps.StreetViewStatus.OK || !data?.location?.latLng) {
              setState(status === g.maps.StreetViewStatus.ZERO_RESULTS ? "none" : "fallback");
              return;
            }
            try {
              const from = { lat: data.location.latLng.lat(), lng: data.location.latLng.lng() };
              panorama = new g.maps.StreetViewPanorama(ref.current, {
                pano: data.location.pano,
                pov: { heading: headingTo(from, { lat, lng }), pitch: 0 },
                zoom: 1,
                addressControl: false, // no "145 R. ..." label
                enableCloseButton: false,
                fullscreenControl: false,
                panControl: false,
                zoomControl: false,
                motionTracking: false,
                motionTrackingControl: false,
                showRoadLabels: false,
              });
              setState("ready");
              timer = setTimeout(() => !cancelled && setSettled(true), 900);
            } catch {
              setState("fallback");
            }
          },
        );
      })
      .catch(() => !cancelled && setState("fallback"));

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      try {
        panorama?.setVisible(false);
      } catch {
        /* nothing to clean up */
      }
    };
  }, [lat, lng]);

  if (state === "fallback") {
    return fallbackSrc ? (
      <iframe
        key={`${lat},${lng}`}
        title="Street View"
        src={fallbackSrc}
        className="w-full h-full"
        referrerPolicy="no-referrer-when-downgrade"
        allow="accelerometer; gyroscope"
      />
    ) : (
      <div className="grid place-items-center h-full text-xs text-muted-foreground">Street View indisponível</div>
    );
  }

  return (
    <>
      <div ref={ref} className="absolute inset-0" />
      {(state === "loading" || (state === "ready" && !settled)) && (
        <div className="absolute inset-0 grid place-items-center bg-graphite/80 pointer-events-none">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando Street View…
          </div>
        </div>
      )}
      {state === "none" && (
        <div className="absolute inset-0 grid place-items-center bg-graphite px-6 text-center text-xs text-muted-foreground">
          Não há imagem do Street View perto deste ponto.
        </div>
      )}
    </>
  );
}
