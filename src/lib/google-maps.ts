declare global {
  interface Window {
    google?: any;
    __initSuaEncruzaMap?: () => void;
  }
}

let loadPromise: Promise<typeof window.google> | null = null;

export function loadGoogleMaps(): Promise<typeof window.google> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.google?.maps) return Promise.resolve(window.google);
  if (loadPromise) return loadPromise;

  const key = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY as string | undefined;
  const channel = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID as string | undefined;
  if (!key) return Promise.reject(new Error("Google Maps key ausente"));

  loadPromise = new Promise((resolve, reject) => {
    window.__initSuaEncruzaMap = () => resolve(window.google!);
    const s = document.createElement("script");
    const params = new URLSearchParams({
      key,
      loading: "async",
      callback: "__initSuaEncruzaMap",
      libraries: "places",
      language: "pt-BR",
      region: "BR",
    });
    if (channel) params.set("channel", channel);
    s.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    s.async = true;
    s.defer = true;
    s.onerror = () => reject(new Error("Falha ao carregar Google Maps"));
    document.head.appendChild(s);
  });
  return loadPromise;
}

// Dark map style matching the spiritual palette
export const MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1a1010" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0e0707" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#a89472" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2b1b18" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#3b2420" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#5a2a22" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#c6a86a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0a0606" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#6e5034" }] },
  { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#1a0e0c" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#3a2018" }] },
];
