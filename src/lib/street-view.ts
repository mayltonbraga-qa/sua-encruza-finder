import type { LatLng } from "./geo";

/**
 * Address of the embedded Street View. Google does not charge for it, unlike the JavaScript
 * panorama (StreetViewPanorama), which is billed each time a crossing is opened.
 * With a known photo it opens exactly that photo, facing `heading`; otherwise Google picks the nearest.
 */
export function streetViewEmbedUrl(
  key: string,
  place: LatLng,
  photo?: { pano: string; heading: number },
): string {
  const params = new URLSearchParams({ key });
  if (photo) params.set("pano", photo.pano);
  else params.set("location", `${place.lat},${place.lng}`);
  params.set("heading", String(photo?.heading ?? 0));
  params.set("pitch", "0");
  params.set("fov", "90");
  return `https://www.google.com/maps/embed/v1/streetview?${params}`;
}
