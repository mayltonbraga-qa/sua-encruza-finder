/** Shown instead of "0 pontos" and a disabled button while there is no position yet. */
const STEPS = [
  "Diga onde você está: use a localização do aparelho ou digite uma cidade ou bairro.",
  "Veja no mapa e na lista as encruzilhadas por perto: em cruz, em T e cruzamentos com várias saídas.",
  "Em Pontos de força, veja cachoeiras, praias, matas, rios, cemitérios e outros lugares por perto.",
  "Toque em uma encruzilhada para ver o Street View, o movimento estimado e abrir a rota a pé.",
];

export function HowItWorks() {
  return (
    <div className="py-4">
      <h2 className="font-display text-xl text-gold">Como funciona</h2>
      <ol className="mt-3 space-y-3">
        {STEPS.map((text, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold/40 text-xs text-gold">{i + 1}</span>
            <span className="text-muted-foreground leading-relaxed">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
