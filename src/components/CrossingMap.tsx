import { useEffect, useRef } from "react";
import { getMapStyle, loadGoogleMaps, prefersDark } from "@/lib/google-maps";
import type { Crossing } from "@/lib/crossings";

interface Props {
  center: { lat: number; lng: number } | null;
  /** Shown (still) while `center` is null, so the screen is never an empty box. */
  idleView?: { lat: number; lng: number; zoom: number };
  crossings: Crossing[];
  selectedId?: number | null;
  onSelect?: (c: Crossing) => void;
  onCenterChange?: (c: { lat: number; lng: number }) => void;
}

// Marker colors follow the "Pedra quente" palette (primary / error / warning)
const COLORS_LIGHT: Record<Crossing["type"], string> = { cruz: "#44403C", t: "#DC2626", multipla: "#D97706" };
const COLORS_DARK: Record<Crossing["type"], string> = { cruz: "#ECE7E2", t: "#F87171", multipla: "#FBBF24" };

export function CrossingMap({ center, idleView, crossings, selectedId, onSelect, onCenterChange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const markersRef = useRef<Map<number, any>>(new Map());
  const resizeRef = useRef<ResizeObserver | null>(null);

  useEffect(() => () => resizeRef.current?.disconnect(), []);

  useEffect(() => {
    let cancelled = false;
    const view = center ?? idleView ?? null;
    if (!ref.current || !view) return;
    loadGoogleMaps().then((g) => {
      if (cancelled || !ref.current) return;
      if (!mapRef.current) {
        mapRef.current = new g.maps.Map(ref.current, {
          center: view,
          // idle (no position yet): a still map of Brazil, nothing to pan or zoom
          zoom: center ? 16 : (idleView?.zoom ?? 4),
          disableDefaultUI: true,
          zoomControl: !!center,
          gestureHandling: center ? "greedy" : "none",
          styles: getMapStyle(),
          clickableIcons: false,
          backgroundColor: prefersDark() ? "#161615" : "#FAF9F7",
          // A flat street map only: no rotation, no tilt. (A rotated map with blank tiles was
          // reported after address searches; the vector renderer is what allows rotating.)
          ...(g.maps.RenderingType ? { renderingType: g.maps.RenderingType.RASTER } : {}),
          mapTypeId: "roadmap",
          heading: 0,
          tilt: 0,
          rotateControl: false,
          headingInteractionEnabled: false,
          tiltInteractionEnabled: false,
        });
        // Tiles stay blank when the map was sized while hidden/animating: tell it whenever its box changes.
        if (typeof ResizeObserver !== "undefined") {
          resizeRef.current?.disconnect();
          resizeRef.current = new ResizeObserver(() => {
            if (!mapRef.current) return;
            const c = mapRef.current.getCenter();
            g.maps.event.trigger(mapRef.current, "resize");
            if (c) mapRef.current.setCenter(c);
          });
          resizeRef.current.observe(ref.current);
        }
        if (onCenterChange) {
          mapRef.current.addListener("dragend", () => {
            const c = mapRef.current.getCenter();
            onCenterChange({ lat: c.lat(), lng: c.lng() });
          });
        }
      } else if (center) {
        // A new place (GPS, searched address, history): jump there with a clean camera.
        const m = mapRef.current;
        m.setOptions({ gestureHandling: "greedy", zoomControl: true });
        m.setCenter(center);
        m.setZoom(16);
        if (m.getHeading?.()) m.setHeading(0);
        if (m.getTilt?.()) m.setTilt(0);
        g.maps.event.trigger(m, "resize");
        m.setCenter(center);
      }
      // user marker (only once there is a position)
      if (!center) return;
      if (!userMarkerRef.current) {
        userMarkerRef.current = new g.maps.Marker({
          position: center,
          map: mapRef.current,
          icon: {
            path: g.maps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: "#2563EB",
            fillOpacity: 1,
            strokeColor: "#FFFFFF",
            strokeWeight: 3,
          },
          zIndex: 999,
        });
      } else {
        userMarkerRef.current.setPosition(center);
      }
    }).catch((e) => console.error(e));
    return () => { cancelled = true; };
  }, [center, idleView, onCenterChange]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || typeof window === "undefined" || !window.google) return;
    const g = window.google;
    const seen = new Set<number>();
    for (const c of crossings) {
      seen.add(c.id);
      let m = markersRef.current.get(c.id);
      const isSel = c.id === selectedId;
      const color = (prefersDark() ? COLORS_DARK : COLORS_LIGHT)[c.type];
      const stroke = prefersDark() ? "#161615" : "#FAF9F7";
      if (!m) {
        m = new g.maps.Marker({
          position: { lat: c.lat, lng: c.lng },
          map,
          icon: {
            path: c.type === "cruz" ? "M -1,-6 1,-6 1,-1 6,-1 6,1 1,1 1,6 -1,6 -1,1 -6,1 -6,-1 -1,-1 Z" : g.maps.SymbolPath.CIRCLE,
            scale: c.type === "cruz" ? (isSel ? 2.2 : 1.6) : isSel ? 8 : 6,
            fillColor: color,
            fillOpacity: 0.95,
            strokeColor: stroke,
            strokeWeight: 1.5,
          },
          zIndex: isSel ? 500 : 100,
        });
        m.addListener("click", () => onSelect?.(c));
        markersRef.current.set(c.id, m);
      } else {
        m.setIcon({
          path: c.type === "cruz" ? "M -1,-6 1,-6 1,-1 6,-1 6,1 1,1 1,6 -1,6 -1,1 -6,1 -6,-1 -1,-1 Z" : g.maps.SymbolPath.CIRCLE,
          scale: c.type === "cruz" ? (isSel ? 2.2 : 1.6) : isSel ? 8 : 6,
          fillColor: color,
          fillOpacity: 0.95,
          strokeColor: stroke,
          strokeWeight: 1.5,
        });
        m.setZIndex(isSel ? 500 : 100);
      }
    }
    // remove stale
    for (const [id, m] of markersRef.current) {
      if (!seen.has(id)) {
        m.setMap(null);
        markersRef.current.delete(id);
      }
    }
  }, [crossings, selectedId, onSelect]);

  useEffect(() => {
    if (!mapRef.current || !selectedId) return;
    const c = crossings.find((x) => x.id === selectedId);
    if (c) mapRef.current.panTo({ lat: c.lat, lng: c.lng });
  }, [selectedId, crossings]);

  return <div ref={ref} className="absolute inset-0 bg-graphite" />;
}
