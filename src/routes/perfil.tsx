import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell, ScreenHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { InstallCard } from "@/components/InstallCard";
import { LoadingLogo } from "@/components/LoadingLogo";
import { softWrapEmail } from "@/lib/text";
import { LogOut, History, MapPin, X } from "lucide-react";
import { toast } from "sonner";

interface HistoryRow { id: string; query: string | null; latitude: number | null; longitude: number | null; created_at: string; }

export const Route = createFileRoute("/perfil")({
  head: () => ({
    meta: [
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
      { property: "og:description", content: "Seu perfil, histórico e configurações no Sua Encruza." },
      { property: "og:title", content: "Perfil — Sua Encruza" },
      { title: "Perfil — Sua Encruza" },
      { name: "description", content: "Seu perfil, histórico e configurações no Sua Encruza." },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<{ id: string; email: string | null; name: string | null } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [ready, setReady] = useState(false); // false until we know whether someone is signed in
  const [history, setHistory] = useState<HistoryRow[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      // getSession reads the saved session (instant); getUser asks the network and made the
      // screen show "Bem-vindo / Entrar" for a few seconds even for signed-in people.
      const { data: sess } = await supabase.auth.getSession();
      if (!active) return;
      const u = sess.session?.user;
      if (!u) { setUser(null); setReady(true); return; }
      const meta = (u.user_metadata ?? {}) as Record<string, any>;
      setUser({ id: u.id, email: u.email ?? null, name: meta.full_name ?? meta.name ?? null });
      setReady(true);
      const { data: h } = await supabase
        .from("history")
        .select("id, query, latitude, longitude, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (active) setHistory((h ?? []) as HistoryRow[]);
    };
    load();
    const sub = supabase.auth.onAuthStateChange(() => load());
    return () => { active = false; sub.data.subscription.unsubscribe(); };
  }, []);

  function openHistory(h: HistoryRow) {
    if (h.latitude == null || h.longitude == null) {
      toast.error("Esta busca não tem localização salva");
      return;
    }
    navigate({ to: "/", search: { lat: h.latitude, lng: h.longitude, q: h.query ?? undefined } });
  }

  async function removeHistory(id: string) {
    const { error } = await supabase.from("history").delete().eq("id", id);
    if (error) { toast.error("Não foi possível remover"); return; }
    setHistory((list) => list.filter((h) => h.id !== id));
  }

  async function clearHistory() {
    if (!user) return;
    if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 4000); return; }
    const { error } = await supabase.from("history").delete().eq("user_id", user.id);
    setConfirmClear(false);
    if (error) { toast.error("Não foi possível limpar"); return; }
    setHistory([]);
    toast.success("Histórico limpo");
  }

  async function signOut() {
    await supabase.auth.signOut();
    toast.success("Você saiu");
    navigate({ to: "/" });
  }

  return (
    <AppShell>
      <ScreenHeader title="Perfil" />
      <div className="px-5 pt-4 pb-6">
        {!ready && (
          <div className="py-16 grid place-items-center text-center">
            <LoadingLogo size={88} label="Carregando perfil" />
            <p className="text-xs text-muted-foreground mt-3">Carregando…</p>
          </div>
        )}

        {ready && !user && (
          <div className="rounded-2xl border border-border bg-card p-6 text-center">
            <div className="inline-flex"><Logo size={48} /></div>
            <h2 className="font-display text-xl text-gold mt-3">Bem-vindo</h2>
            <p className="text-sm text-muted-foreground mt-1 italic">
              "Encontre o caminho certo para sua caminhada espiritual."
            </p>
            <Button onClick={() => navigate({ to: "/auth" })} className="mt-4 bg-gradient-gold text-gold-foreground hover:opacity-90">
              Entrar ou cadastrar
            </Button>
            <p className="text-[11px] text-muted-foreground mt-3">Login é opcional.</p>
          </div>
        )}

        {ready && user && (
          <>
            <div className="rounded-2xl border border-border bg-card p-5 flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-gradient-gold grid place-items-center font-display text-2xl text-gold-foreground">
                {(user.name ?? user.email ?? "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display text-lg break-words">{user.name ?? "Caminhante"}</div>
                <div className="text-xs text-muted-foreground break-words">{softWrapEmail(user.email ?? "")}</div>
              </div>
              <Button variant="outline" size="sm" onClick={signOut} className="border-border">
                <LogOut className="h-3.5 w-3.5 mr-1.5" /> Sair
              </Button>
            </div>

            <div className="mt-6">
              <div className="flex items-center gap-2 mb-2">
                <History className="h-4 w-4 text-gold" />
                <h2 className="font-display text-lg flex-1">Histórico de buscas</h2>
                {history.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={clearHistory} className="text-xs text-muted-foreground h-7 px-2">
                    {confirmClear ? "Toque para confirmar" : "Limpar"}
                  </Button>
                )}
              </div>
              <div className="divider-gold mb-3" />
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhuma busca recente.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {history.map((h) => (
                    <li key={h.id} className="rounded-lg border border-border bg-card/60 flex items-center">
                      <button
                        type="button"
                        onClick={() => openHistory(h)}
                        className="flex-1 min-w-0 p-3 flex items-center gap-3 text-left hover:bg-card/80 rounded-l-lg"
                      >
                        <MapPin className="h-4 w-4 text-gold shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate">{h.query ?? "Localização"}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {new Date(h.created_at).toLocaleString("pt-BR")}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeHistory(h.id)}
                        aria-label="Remover do histórico"
                        className="p-3 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        <InstallCard />

        <div className="mt-8 text-center text-[11px] text-muted-foreground italic">
          Sua Encruza · com respeito a todas as tradições
        </div>
        <div className="mt-2 text-center text-[11px]">
          <Link to="/privacidade" className="text-muted-foreground underline underline-offset-2">
            Política de privacidade
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
