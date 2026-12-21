import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useNavigate,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useRef, lazy, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { initPwa } from "@/lib/pwa";
import { startedAsRecovery } from "@/lib/recovery";
import { supabase } from "@/integrations/supabase/client";
import { APP_VERSION } from "@/lib/version";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-display text-gold">404</h1>
        <h2 className="mt-4 text-xl font-display">Caminho não encontrado</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A encruzilhada que você procura não existe nesta vereda.
        </p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-gold px-4 py-2 text-sm font-medium text-gold-foreground hover:opacity-90">
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function RootErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => { reportLovableError(error, { boundary: "tanstack_root_error_component" }); }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-display text-gold">A vela apagou</h1>
        <p className="mt-2 text-sm text-muted-foreground">Algo não deu certo. Acenda novamente.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="rounded-md bg-gold px-4 py-2 text-sm font-medium text-gold-foreground">
            Tentar de novo
          </button>
          <a href="/" className="rounded-md border border-border px-4 py-2 text-sm">Início</a>
        </div>
      </div>
    </div>
  );
}

const ErrorComponent = lazy(async () => ({ default: RootErrorComponent }));

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#FAF9F7", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#161615", media: "(prefers-color-scheme: dark)" },
      { title: "Sua Encruza — Encontre sua encruzilhada" },
      { name: "description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
      { name: "author", content: "Sua Encruza" },
      { name: "app-version", content: APP_VERSION },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Sua Encruza" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { property: "og:title", content: "Sua Encruza — Encontre sua encruzilhada" },
      { property: "og:description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Sua Encruza" },
      { property: "og:locale", content: "pt_BR" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Sua Encruza — Encontre sua encruzilhada" },
      { name: "twitter:description", content: "Procure a encruzilhada certa para sua oferenda, perto de você. Para Umbanda, Quimbanda e Candomblé. Tecnologia com muito axé. 🔱" },
    ],
    links: [
      { rel: "preconnect", href: "https://maps.googleapis.com" },
      { rel: "preconnect", href: "https://maps.gstatic.com", crossOrigin: "anonymous" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/icons/favicon-48.png?v=2" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icons/icon-192.png?v=2" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon.png?v=2" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      { rel: "stylesheet", id: "app-fonts", media: "print", href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,500&family=Inter:wght@300;400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" data-app-version={APP_VERSION}>
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // Paint immediately with the existing fallback fonts; activate the same brand
  // fonts after hydration, without a render-blocking third-party stylesheet.
  useEffect(() => { document.getElementById("app-fonts")?.setAttribute("media", "all"); }, []);
  useEffect(() => { initPwa(); }, []);

  // The "esqueci minha senha" e-mail link may open on any page: always end up on the new-password screen.
  const navigate = useNavigate();
  const recoveryHandled = useRef(false);
  useEffect(() => {
    const goToReset = () => {
      if (recoveryHandled.current) return;
      recoveryHandled.current = true;
      navigate({ to: "/redefinir-senha", replace: true });
    };
    if (startedAsRecovery) goToReset();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") goToReset();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster theme="system" position="top-center" />
    </QueryClientProvider>
  );
}
