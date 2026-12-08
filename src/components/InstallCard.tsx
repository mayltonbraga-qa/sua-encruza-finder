import { Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstall } from "@/lib/pwa";

/** "Add to home screen" card. Shows nothing when already installed or when the browser can't install. */
export function InstallCard() {
  const { installed, canPrompt, ios, install } = useInstall();
  if (installed || (!canPrompt && !ios)) return null;

  return (
    <div className="mt-6 rounded-xl border border-border bg-card/60 p-4">
      <div className="flex items-start gap-3">
        <Smartphone className="h-5 w-5 text-gold shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <div className="font-display text-lg leading-tight">Instalar na tela inicial</div>
          {canPrompt ? (
            <>
              <p className="text-xs text-muted-foreground mt-1">
                Abra o Sua Encruza como um app, em tela cheia, direto do ícone.
              </p>
              <Button onClick={install} size="sm" className="mt-3 bg-primary text-primary-foreground hover:bg-primary/90">
                Instalar
              </Button>
            </>
          ) : (
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              No iPhone: toque em <Share className="inline h-3.5 w-3.5 -mt-0.5" /> <strong>Compartilhar</strong> e depois em{" "}
              <strong>Adicionar à Tela de Início</strong>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
