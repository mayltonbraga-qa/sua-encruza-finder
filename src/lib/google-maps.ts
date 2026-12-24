declare global {
  interface Window {
    google?: any;
    __initSuaEncruzaMap?: () => void;
  }
}

let loadPromise: Promise<typeof window.google> | null = null;

/** Address of the Maps script, or null without a key. One source, so the early preload always matches. */
export function googleMapsUrl(): string | null {
  const key = import.meta.env?.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
  const channel = import.meta.env?.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID as string | undefined;
  if (!key) return null;
  const params = new URLSearchParams({
    key,
    loading: "async",
    callback: "__initSuaEncruzaMap",
    libraries: "places",
    language: "pt-BR",
    region: "BR",
  });
  if (channel) params.set("channel", channel);
  return `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
}

export function loadGoogleMaps(): Promise<typeof window.google> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  // The pending load goes first: `google.maps` exists before `Map` does, and using it that early leaves the map blank.
  if (loadPromise) return loadPromise;
  if (window.google?.maps?.Map) return Promise.resolve(window.google);

  const url = googleMapsUrl();
  if (!url) return Promise.reject(new Error("Google Maps key ausente"));

  loadPromise = new Promise((resolve, reject) => {
    window.__initSuaEncruzaMap = () => resolve(window.google!);
    const s = document.createElement("script");
    s.src = url;
    s.async = true;
    s.defer = true;
    s.onerror = () => reject(new Error("Falha ao carregar Google Maps"));
    document.head.appendChild(s);
  });
  return loadPromise;
}

// Map styles matching "Pedra quente" (light + dark)
export const MAP_STYLE_LIGHT = [
  { elementType: "geometry", stylers: [{ color: "#FAF9F7" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#FAF9F7" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#57534E" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#E7E5E4" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#EFEDE9" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#D6D3D1" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#44403C" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#DDE3E8" }] },
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#EFEDE9" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#D6D3D1" }] },
];

export const MAP_STYLE_DARK = [
  { elementType: "geometry", stylers: [{ color: "#161615" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#161615" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#A7A29F" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2E2E2C" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#3A3937" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#4A4845" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#ECE7E2" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0E0E0D" }] },
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#242423" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#3A3937" }] },
];

export function prefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

export function getMapStyle() {
  return prefersDark() ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
}
