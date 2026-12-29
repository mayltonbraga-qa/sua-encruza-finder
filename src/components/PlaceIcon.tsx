import { PLACE_ICONS } from "@/lib/place-icons";
import { PLACE_INFO, type PlaceKind } from "@/lib/places";

/** The color follows the light or dark theme; older browsers keep the text color. */
export const placeColor = (kind: PlaceKind) => `light-dark(${PLACE_INFO[kind].color}, ${PLACE_INFO[kind].colorDark})`;

export function PlaceIcon({ kind, size = 20, className }: { kind: PlaceKind; size?: number; className?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}
      dangerouslySetInnerHTML={{ __html: PLACE_ICONS[kind] }}
    />
  );
}

export function PlaceBadge({ kind }: { kind: PlaceKind }) {
  return (
    <div
      className="h-10 w-10 shrink-0 grid place-items-center rounded-full border"
      style={{ color: placeColor(kind), borderColor: "color-mix(in oklab, currentColor 40%, transparent)", background: "color-mix(in oklab, currentColor 10%, transparent)" }}
    >
      <PlaceIcon kind={kind} size={22} />
    </div>
  );
}
