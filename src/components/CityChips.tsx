import { QUICK_CITIES, type QuickCity } from "@/lib/quick-cities";

/** One-tap cities for people who have no GPS yet. */
export function CityChips({ onPick }: { onPick: (city: QuickCity) => void }) {
  return (
    <div className="mt-5">
      <p className="text-xs text-muted-foreground mb-2">Ou escolha uma cidade:</p>
      <div className="flex flex-wrap justify-center gap-2">
        {QUICK_CITIES.map((city) => (
          <button
            key={city.city}
            type="button"
            onClick={() => onPick(city)}
            className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs text-foreground hover:bg-secondary/70"
          >
            {city.city}
          </button>
        ))}
      </div>
    </div>
  );
}
