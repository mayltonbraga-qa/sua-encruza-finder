export interface QuickCity {
  city: string;
  state: string;
  lat: number;
  lng: number;
}

/** One-tap cities. The positions (city centers) are fixed so the buttons work without the geocoder. */
export const QUICK_CITIES: readonly QuickCity[] = [
  { city: "São Paulo", state: "SP", lat: -23.5505, lng: -46.6333 },
  { city: "Rio de Janeiro", state: "RJ", lat: -22.9068, lng: -43.1729 },
  { city: "Belo Horizonte", state: "MG", lat: -19.9167, lng: -43.9345 },
  { city: "Brasília", state: "DF", lat: -15.7942, lng: -47.8822 },
  { city: "Salvador", state: "BA", lat: -12.9777, lng: -38.5016 },
  { city: "Fortaleza", state: "CE", lat: -3.7319, lng: -38.5267 },
  { city: "Recife", state: "PE", lat: -8.0578, lng: -34.8829 },
  { city: "Curitiba", state: "PR", lat: -25.4284, lng: -49.2733 },
  { city: "Porto Alegre", state: "RS", lat: -30.0346, lng: -51.2177 },
];
