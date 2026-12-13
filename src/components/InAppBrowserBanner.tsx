import { useEffect, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { detectInAppBrowser, openInBrowserSteps, type InAppName } from "@/lib/inapp-browser";

const DISMISS_KEY = "se.inappBannerDismissed";

/** Shown only inside the Instagram/Facebook/TikTok browsers, where the GPS usually does not work. */
export function InAppBrowserBanner() {
  const [info, setInfo] = useState<{ name: InAppName; steps: string } | null>(null);
  const [showUrl, setShowUrl] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const name = detectInAppBrowser(navigator.userAgent);
    if (!name) return;
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* storage blocked: show the notice anyway */
    }
    setInfo({ name, steps: openInBrowserSteps(navigator.userAgent, navigator.maxTouchPoints) });
  }, []);

  if (!info) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* nothing to remember it with */
    }
    setInfo(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copiado", { description: "Cole no Chrome ou no Safari." });
    } catch {
      // These browsers often block the clipboard: show the address so it can be copied by hand.
      setShowUrl(true);
      setTimeout(() => urlRef.current?.select(), 50);
    }
  };

  return (
    <div role="note" className="mx-3 mt-3 rounded-xl border border-gold/40 bg-card p-3 shadow-soft">
      <div className="flex items-start gap-2">
        <ExternalLink className="h-4 w-4 mt-0.5 shrink-0 text-gold" />
        <div className="flex-1 min-w-0 text-sm">
          <p className="font-medium">Você abriu o app dentro do {info.name}</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Nesse navegador a localização costuma não funcionar. {info.steps}
          </p>
          {showUrl && (
            <input
              ref={urlRef}
              readOnly
              value={typeof window !== "undefined" ? window.location.href : ""}
              aria-label="Endereço do app para copiar"
              className="mt-2 w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"
            />
          )}
          <Button type="button" size="sm" variant="outline" onClick={copy} className="mt-2 h-8 text-xs">
            Copiar link
          </Button>
        </div>
        <button type="button" onClick={dismiss} aria-label="Fechar aviso" className="p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
