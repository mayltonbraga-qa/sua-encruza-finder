/** One-tap cities for people who have no GPS yet. Same search as typing the name. */
export const QUICK_CITIES = [
  "São Paulo, SP",
  "Rio de Janeiro, RJ",
  "Belo Horizonte, MG",
  "Brasília, DF",
  "Salvador, BA",
  "Fortaleza, CE",
  "Recife, PE",
  "Curitiba, PR",
  "Porto Alegre, RS",
] as const;

export function CityChips({ onPick }: { onPick: (city: string) => void }) {
  return (
    <div className="mt-5">
      <p className="text-xs text-muted-foreground mb-2">Ou escolha uma cidade:</p>
      <div className="flex flex-wrap justify-center gap-2">
        {QUICK_CITIES.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => onPick(city)}
            className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs text-foreground hover:bg-secondary/70"
          >
            {city.split(",")[0]}
          </button>
        ))}
      </div>
    </div>
  );
}
