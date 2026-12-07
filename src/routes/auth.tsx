import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell, ScreenHeader } from "@/components/AppShell";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { toast } from "sonner";
import { Mail, Lock, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Sua Encruza" },
      { name: "description", content: "Entre para salvar suas encruzilhadas favoritas e seu histórico de caminhada." },
      { property: "og:title", content: "Entrar — Sua Encruza" },
      { property: "og:description", content: "Entre para salvar suas encruzilhadas favoritas e seu histórico de caminhada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/perfil" });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Conta criada", { description: "Confira seu email se a confirmação estiver ativa." });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: "/perfil" });
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível entrar");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) { toast.error("Falha no Google"); setBusy(false); return; }
    if (r.redirected) return;
    navigate({ to: "/perfil" });
  }

  return (
    <AppShell hideNav>
      <div className="px-5 pt-[max(env(safe-area-inset-top),1rem)]">
        <button onClick={() => navigate({ to: "/" })} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao mapa
        </button>
      </div>

      <div className="px-6 pt-8 pb-6 text-center">
        <div className="inline-flex"><Logo size={64} /></div>
        <h1 className="font-display text-3xl text-gold mt-3">Sua Encruza</h1>
        <p className="text-xs text-muted-foreground italic mt-1">
          Entre para guardar suas encruzilhadas e seu histórico
        </p>
      </div>

      <div className="px-6">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-altar">
          <div className="grid grid-cols-2 gap-1 p-1 bg-secondary rounded-lg mb-5">
            <button onClick={() => setMode("signin")} className={`text-sm py-2 rounded-md transition ${mode === "signin" ? "bg-card text-gold" : "text-muted-foreground"}`}>Entrar</button>
            <button onClick={() => setMode("signup")} className={`text-sm py-2 rounded-md transition ${mode === "signup" ? "bg-card text-gold" : "text-muted-foreground"}`}>Cadastrar</button>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Email</Label>
              <div className="relative mt-1">
                <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 pl-9 bg-input border-border" placeholder="voce@email.com" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Senha</Label>
              <div className="relative mt-1">
                <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pl-9 bg-input border-border" placeholder="••••••••" />
              </div>
            </div>
            <Button type="submit" disabled={busy} className="h-11 bg-gradient-gold text-gold-foreground hover:opacity-90 font-medium">
              {mode === "signin" ? "Entrar" : "Criar conta"}
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">ou</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Button onClick={google} disabled={busy} variant="outline" className="w-full h-11 border-border bg-secondary hover:bg-secondary/80">
            <GoogleIcon /> <span className="ml-2">Continuar com Google</span>
          </Button>
        </div>

        <p className="text-[11px] text-center text-muted-foreground mt-4">
          Login é opcional. Você pode usar o mapa sem cadastro.
        </p>
      </div>
    </AppShell>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4">
      <path fill="#EA4335" d="M12 11v3.2h7.5c-.3 1.7-2 5.1-7.5 5.1-4.5 0-8.1-3.7-8.1-8.3S7.5 2.7 12 2.7c2.6 0 4.3 1.1 5.3 2l3.6-3.5C18.7-.4 15.7-1.5 12-1.5 5.3-1.5-.2 4-.2 11s5.5 12.5 12.2 12.5c7 0 11.7-4.9 11.7-11.9 0-.8-.1-1.4-.2-2.1H12z" />
    </svg>
  );
}
