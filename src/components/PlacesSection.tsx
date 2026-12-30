import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PlaceBadge, PlaceIcon, placeColor } from "@/components/PlaceIcon";
import { formatDistance, formatRadius } from "@/lib/crossings";
import { countKinds, PLACE_INFO, PLACE_KINDS, PLACE_RADII, placeTitle, type PlaceKind, type PowerPlace } from "@/lib/places";

interface Props {
  /** Every place within the radius; the kind filter is applied by the page (the map uses it too). */
  all: PowerPlace[];
  visible: PowerPlace[];
  kind: PlaceKind | null;
  onKind: (k: PlaceKind | null) => void;
  radius: number;
  onRadius: (r: number) => void;
  loading: boolean;
  problem: string | null;
  onRetry: () => void;
  onSelect: (p: PowerPlace) => void;
}

const chip = "h-9 shrink-0 rounded-full border px-3 gap-1.5 text-[13px] font-medium";
const PAGE = 50;

export function PlacesSection({ all, visible, kind, onKind, radius, onRadius, loading, problem, onRetry, onSelect }: Props) {
  const counts = useMemo(() => countKinds(all), [all]);
  const [pageSize, setPageSize] = useState(PAGE);
  useEffect(() => setPageSize(PAGE), [kind, radius]);
  const strip = useRef<HTMLDivElement>(null);
  // the active filter can be off screen when the tab opens or the page reloads
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !on) return;
    const b = box.getBoundingClientRect();
    const c = on.getBoundingClientRect();
    if (c.left < b.left || c.right > b.right) box.scrollLeft += c.left - b.left - (b.width - c.width) / 2;
  }, [kind]);
  const chipClass = (on: boolean) => `${chip} ${on ? "bg-primary text-primary-foreground border-primary hover:bg-primary hover:text-primary-foreground" : "border-border"}`;

  return (
    <>
      <div ref={strip} role="group" aria-label="Tipo de lugar" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Button type="button" variant="outline" aria-pressed={kind === null} onClick={() => onKind(null)} className={chipClass(kind === null)}>
          Todos
        </Button>
        {PLACE_KINDS.map((k) => (
          <Button
            key={k} type="button" variant="outline" aria-pressed={kind === k}
            onClick={() => onKind(kind === k ? null : k)}
            className={`${chipClass(kind === k)} ${!loading && counts[k] === 0 && kind !== k ? "text-muted-foreground" : ""}`}
          >
            <span style={kind === k ? undefined : { color: placeColor(k) }}><PlaceIcon kind={k} size={18} /></span>
            {PLACE_INFO[k].label}
          </Button>
        ))}
      </div>

      <div role="group" aria-label="Distância" className="mt-2 flex items-center gap-2">
        <span className="mr-auto text-xs text-muted-foreground">Distância</span>
        {PLACE_RADII.map((r) => (
          <Button
            key={r} type="button" variant="outline" size="sm" aria-pressed={radius === r} onClick={() => onRadius(r)}
            className={`rounded-full px-3 text-xs ${radius === r ? "border-primary font-semibold" : "border-border text-muted-foreground"}`}
          >
            {formatRadius(r)}
          </Button>
        ))}
      </div>

      <div className="mt-3 mb-2 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl text-gold">{kind ? PLACE_INFO[kind].plural : "Pontos de força próximos"}</h2>
        <span className="shrink-0 text-xs text-muted-foreground">
          {loading ? (all.length > 0 ? "Atualizando…" : "Buscando…") : `${visible.length} ${visible.length === 1 ? "lugar" : "lugares"}`}
        </span>
      </div>

      {problem && (
        <div role="status" className="mb-3 rounded-xl border border-border bg-card p-3">
          <p className="text-sm text-muted-foreground">{problem}</p>
          <Button variant="outline" className="mt-2" disabled={loading} onClick={onRetry}>Tentar novamente</Button>
        </div>
      )}

      {visible.length === 0 && !loading && !problem && (
        <div className="py-8 text-center text-sm text-muted-foreground">
          <p>
            {kind ? PLACE_INFO[kind].none : "Nenhum lugar registrado"} em até {formatRadius(radius)}.{" "}
            {radius < PLACE_RADII[PLACE_RADII.length - 1] ? "Aumente a distância para procurar mais longe." : "O mapa ainda não tem todos os lugares e cobre só o Brasil."}
          </p>
          {all.length > 0 && (
            <>
              <p className="mt-3 text-foreground">{all.length === 1 ? "Há 1 lugar de outro tipo" : `Há ${all.length} lugares de outros tipos`}</p>
              <Button type="button" variant="outline" className="mt-2" onClick={() => onKind(null)}>Ver todos</Button>
            </>
          )}
        </div>
      )}

      <ul aria-busy={loading} className="flex flex-col gap-2">
        {visible.slice(0, pageSize).map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onSelect(p)} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition hover:border-gold/40 hover:bg-card/80">
              <PlaceBadge kind={p.kind} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{placeTitle(p)}</div>
                {p.name && <div className="truncate text-xs text-muted-foreground">{PLACE_INFO[p.kind].label}</div>}
              </div>
              {/* a place without a name already has the distance in its title */}
              {p.name && p.distanceMeters != null && <div className="font-display text-sm text-gold">{formatDistance(p.distanceMeters)}</div>}
            </button>
          </li>
        ))}
      </ul>
      {visible.length > pageSize && (
        <Button variant="outline" onClick={() => setPageSize((n) => n + PAGE)} className="mt-3 w-full">
          Mostrar mais ({visible.length - pageSize} restantes)
        </Button>
      )}
      {all.length > 0 && (
        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          Dados: © colaboradores do{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">OpenStreetMap</a>.
          Podem faltar lugares.
        </p>
      )}
    </>
  );
}
