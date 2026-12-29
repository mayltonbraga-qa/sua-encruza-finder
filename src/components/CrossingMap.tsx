import { memo, useEffect, useRef, useState } from "react";
import { getMapStyle, loadGoogleMaps, prefersDark } from "@/lib/google-maps";
import type { Center } from "@/lib/last-center";
import type { Crossing } from "@/lib/crossings";
import { groupUrl, pinUrl } from "@/lib/place-icons";
import { groupPlaces, openGroup } from "@/lib/place-clusters";
import { PLACE_INFO, placeName, type PowerPlace } from "@/lib/places";

interface Props {
  center: Center | null;
  /** Shown (still) while `center` is null, so the screen is never an empty box. */
  idleView?: { lat: number; lng: number; zoom: number };
  crossings: Crossing[];
  places?: PowerPlace[];
  onSelectPlace?: (p: PowerPlace) => void;
  /** Zoom around `center`: power places are farther apart than crossings. */
  zoom?: number;
  selectedId?: number | null;
  onSelect?: (c: Crossing) => void;
  onCenterChange?: (c: { lat: number; lng: number }) => void;
}

// Marker colors follow the "Pedra quente" palette (primary / error / warning)
const COLORS_LIGHT: Record<Crossing["type"], string> = { cruz: "#44403C", t: "#DC2626", multipla: "#D97706" };
const COLORS_DARK: Record<Crossing["type"], string> = { cruz: "#ECE7E2", t: "#F87171", multipla: "#FBBF24" };

/** Icon + stacking of a marker. `key` changes only when the marker has to be redrawn. */
function markerLook(g: any, type: Crossing["type"], isSel: boolean) {
  const dark = prefersDark();
  const cruz = type === "cruz";
  return {
    key: `${type}|${isSel}|${dark}`,
    zIndex: isSel ? 500 : 100,
    icon: {
      path: cruz ? "M -1,-6 1,-6 1,-1 6,-1 6,1 1,1 1,6 -1,6 -1,1 -6,1 -6,-1 -1,-1 Z" : g.maps.SymbolPath.CIRCLE,
      scale: cruz ? (isSel ? 2.2 : 1.6) : isSel ? 8 : 6,
      fillColor: (dark ? COLORS_DARK : COLORS_LIGHT)[type],
      fillOpacity: 0.95,
      strokeColor: dark ? "#161615" : "#FAF9F7",
      strokeWeight: 1.5,
    },
  };
}

/** The blue dot means "you are here", so it is only for the GPS. Any other starting point is a ring. */
function originLook(g: any, isGps: boolean) {
  const dark = prefersDark();
  return {
    path: g.maps.SymbolPath.CIRCLE,
    scale: 7,
    fillColor: isGps ? "#2563EB" : dark ? "#161615" : "#FFFFFF",
    fillOpacity: 1,
    strokeColor: isGps ? "#FFFFFF" : dark ? "#ECE7E2" : "#44403C",
    strokeWeight: isGps ? 3 : 4,
  };
}

const NO_PLACES: PowerPlace[] = [];

// memo: typing in the search box re-renders the page, and must not touch the map or its markers.
export const CrossingMap = memo(function CrossingMap({ center, idleView, crossings, places = NO_PLACES, onSelectPlace, zoom = 16, selectedId, onSelect, onCenterChange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const markersRef = useRef<Map<number, { marker: any; look: string }>>(new Map());
  const placeMarkersRef = useRef<Map<string, any>>(new Map());
  const zoomRef = useRef(zoom);
  /** What the map really shows, after the person zooms by hand. */
  const [mapZoom, setMapZoom] = useState(zoom);
  // Crossings can arrive before the map does: draw them as soon as it exists.
  const [mapReady, setMapReady] = useState(false);
  const resizeRef = useRef<ResizeObserver | null>(null);

  useEffect(() => () => resizeRef.current?.disconnect(), []);

  useEffect(() => {
    let cancelled = false;
    const at = center && { lat: center.lat, lng: center.lng };
    const view = at ?? idleView ?? null;
    if (!ref.current || !view) return;
    loadGoogleMaps().then((g) => {
      if (cancelled || !ref.current) return;
      if (!mapRef.current) {
        mapRef.current = new g.maps.Map(ref.current, {
          center: { lat: view.lat, lng: view.lng },
          // idle (no position yet): a still map of Brazil, nothing to pan or zoom
          zoom: center ? zoomRef.current : (idleView?.zoom ?? 4),
          disableDefaultUI: true,
          zoomControl: !!center,
          // The default corner is where the page puts "Localizar".
          zoomControlOptions: { position: g.maps.ControlPosition.RIGHT_CENTER },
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
        setMapReady(true);
        setMapZoom(zoomRef.current); // the distance may have changed while the map was loading
        mapRef.current.addListener("zoom_changed", () => {
          const z = mapRef.current.getZoom();
          if (typeof z === "number") setMapZoom(Math.round(z));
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
      } else if (at) {
        // A new place (GPS, searched address, history): jump there with a clean camera.
        const m = mapRef.current;
        m.setOptions({ gestureHandling: "greedy", zoomControl: true });
        m.setCenter(at);
        m.setZoom(zoomRef.current);
        if (m.getHeading?.()) m.setHeading(0);
        if (m.getTilt?.()) m.setTilt(0);
        g.maps.event.trigger(m, "resize");
        m.setCenter(at);
      }
      // user marker (only once there is a position)
      if (!center) return;
      const isGps = center.origin?.from === "gps";
      const icon = originLook(g, isGps);
      const title = isGps ? "Sua localização" : "Ponto de partida das distâncias";
      if (!userMarkerRef.current) {
        userMarkerRef.current = new g.maps.Marker({ position: { lat: center.lat, lng: center.lng }, map: mapRef.current, icon, title, zIndex: 999, clickable: false });
      } else {
        userMarkerRef.current.setPosition({ lat: center.lat, lng: center.lng });
        userMarkerRef.current.setIcon(icon);
        userMarkerRef.current.setTitle?.(title);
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
      const look = markerLook(g, c.type, c.id === selectedId);
      const drawn = markersRef.current.get(c.id);
      if (!drawn) {
        const marker = new g.maps.Marker({
          position: { lat: c.lat, lng: c.lng },
          map,
          icon: look.icon,
          zIndex: look.zIndex,
        });
        marker.addListener("click", () => onSelect?.(c));
        markersRef.current.set(c.id, { marker, look: look.key });
      } else if (drawn.look !== look.key) {
        drawn.marker.setIcon(look.icon);
        drawn.marker.setZIndex(look.zIndex);
        drawn.look = look.key;
      }
    }
    // remove stale
    for (const [id, { marker }] of markersRef.current) {
      if (!seen.has(id)) {
        marker.setMap(null);
        markersRef.current.delete(id);
      }
    }
  }, [crossings, selectedId, onSelect, mapReady]);

  useEffect(() => {
    if (zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    if (!mapRef.current || !center) return;
    mapRef.current.setCenter({ lat: center.lat, lng: center.lng });
    mapRef.current.setZoom(zoom);
  }, [zoom, center]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || typeof window === "undefined" || !window.google) return;
    const g = window.google;
    const seen = new Set<string>();
    groupPlaces(places, mapZoom, selectedId).forEach((group, i) => {
      const [first] = group.places;
      const single = group.places.length === 1;
      const selected = single && first.id === selectedId;
      // The key says everything that is drawn: another key is another marker.
      const key = single ? `${first.id}|${selected}` : group.places.map((p) => p.id).join();
      seen.add(key);
      if (placeMarkersRef.current.has(key)) return;
      const sameKind = group.places.every((p) => p.kind === first.kind);
      const [width, height] = !single ? [40, 40] : selected ? [44, 54] : [32, 40];
      const marker = new g.maps.Marker({
        position: { lat: group.lat, lng: group.lng },
        map,
        icon: {
          url: single ? pinUrl(first.kind, PLACE_INFO[first.kind].color) : groupUrl(group.places.length, sameKind ? PLACE_INFO[first.kind].color : undefined),
          scaledSize: new g.maps.Size(width, height),
          // above its point, like the pins: the starting point must not cover the number
          anchor: new g.maps.Point(width / 2, single ? height - 1 : height + 10),
        },
        zIndex: selected ? 900 : 500 - Math.min(i, 400), // the nearest one stays on top
        title: single ? placeName(first) : `${group.places.length} lugares, toque para aproximar`,
      });
      marker.addListener("click", () => {
        if (single) {
          onSelectPlace?.(first);
          return;
        }
        const box = ref.current;
        const view = openGroup(group, map.getZoom() ?? mapZoom, { width: box?.clientWidth ?? 390, height: box?.clientHeight ?? 480 });
        map.setZoom(view.zoom);
        map.panTo({ lat: view.lat, lng: view.lng });
      });
      placeMarkersRef.current.set(key, marker);
    });
    for (const [key, marker] of placeMarkersRef.current) {
      if (seen.has(key)) continue;
      marker.setMap(null);
      placeMarkersRef.current.delete(key);
    }
  }, [places, selectedId, onSelectPlace, mapReady, mapZoom]);

  useEffect(() => {
    if (!mapRef.current || !selectedId) return;
    const c = crossings.find((x) => x.id === selectedId) ?? places.find((x) => x.id === selectedId);
    if (c) mapRef.current.panTo({ lat: c.lat, lng: c.lng });
  }, [selectedId, crossings, places]);

  return <div ref={ref} className="absolute inset-0 bg-graphite" />;
});
