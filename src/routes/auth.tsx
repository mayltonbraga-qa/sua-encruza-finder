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
import { Mail, MailCheck, Lock, ArrowLeft } from "lucide-react";
import { peekLoginReturn, tabStorage } from "@/lib/login-return";
import { describeAuthError, signupOutcome } from "@/lib/auth-messages";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { property: "og:title", content: "Entrar — Sua Encruza" },
      { property: "og:description", content: "Entre para salvar suas encruzilhadas favoritas e seu histórico de caminhada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Entrar — Sua Encruza" },
      { name: "description", content: "Entre para salvar suas encruzilhadas favoritas e seu histórico de caminhada." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  // Someone who came from a crossing goes back to it (the map reopens it). Decided once: the map
  // forgets the place as soon as it uses it.
  const [afterLogin] = useState<"/" | "/perfil">(() => (peekLoginReturn(tabStorage()) ? "/" : "/perfil"));
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  // Set after sign-up (or a login that needs it): the e-mail we are waiting to be confirmed.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: afterLogin });
    });
    // If the e-mail is confirmed in another tab, this screen moves on by itself.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") return;
      if (session) navigate({ to: afterLogin });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate, afterLogin]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        const outcome = signupOutcome(data);
        if (outcome === "signed-in") {
          toast.success("Conta criada");
          navigate({ to: afterLogin });
        } else if (outcome === "exists") {
          toast.error("Este e-mail já tem cadastro", { description: "Tente entrar com ele." });
          setMode("signin");
        } else {
          // Not logged in yet: say so clearly instead of going to a profile that looks logged out.
          setPendingEmail(email);
          setCooldown(60);
        }
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      navigate({ to: afterLogin });
    } catch (e: any) {
      const issue = describeAuthError(e?.message);
      if (issue.kind === "unconfirmed") setPendingEmail(email);
      else toast.error(issue.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReset(e?: React.FormEvent) {
    e?.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    setBusy(false);
    if (error) {
      toast.error(describeAuthError(error.message).message);
      return;
    }
    setForgotSent(true);
    setCooldown(60);
  }

  function closeForgot() {
    setForgotOpen(false);
    setForgotSent(false);
  }

  async function resend() {
    if (!pendingEmail) return;
    setBusy(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: pendingEmail,
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) {
      toast.error(describeAuthError(error.message).message);
      return;
    }
    setCooldown(60);
    toast.success("E-mail reenviado");
  }

  async function google() {
    setBusy(true);
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) { toast.error("Falha no Google"); setBusy(false); return; }
    if (r.redirected) return;
    navigate({ to: afterLogin });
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
          {pendingEmail ? (
            <div className="text-center">
              <div className="mx-auto h-14 w-14 rounded-full grid place-items-center bg-gold/10 border border-gold/40 text-gold">
                <MailCheck className="h-7 w-7" />
              </div>
              <h2 className="font-display text-2xl text-gold mt-4">Confirme seu e-mail</h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Enviamos um link para <strong className="text-foreground break-all">{pendingEmail}</strong>. Abra o e-mail e
                toque no link para ativar a conta. Só depois disso você consegue entrar.
              </p>
              <p className="text-xs text-muted-foreground mt-2">Não chegou? Olhe a caixa de spam.</p>
              <div className="flex flex-col gap-2 mt-5">
                <Button onClick={resend} disabled={busy || cooldown > 0} variant="outline" className="border-border bg-secondary hover:bg-secondary/80">
                  {cooldown > 0 ? `Reenviar e-mail (${cooldown}s)` : "Reenviar e-mail"}
                </Button>
                <Button onClick={() => { setPendingEmail(null); setMode("signin"); }} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  Já confirmei, entrar
                </Button>
                <Button onClick={() => setPendingEmail(null)} variant="ghost" className="text-muted-foreground">
                  Usar outro e-mail
                </Button>
              </div>
            </div>
          ) : forgotOpen ? (
            <div>
              <h2 className="font-display text-2xl text-gold text-center">Esqueci minha senha</h2>
              {forgotSent ? (
                <div className="text-center">
                  <div className="mx-auto h-14 w-14 rounded-full grid place-items-center bg-gold/10 border border-gold/40 text-gold mt-4">
                    <MailCheck className="h-7 w-7" />
                  </div>
                  <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
                    Se existir uma conta com <strong className="text-foreground break-all">{email}</strong>, enviamos um link
                    para criar uma nova senha. Olhe também a caixa de spam.
                  </p>
                  <div className="flex flex-col gap-2 mt-5">
                    <Button onClick={() => sendReset()} disabled={busy || cooldown > 0} variant="outline" className="border-border bg-secondary hover:bg-secondary/80">
                      {cooldown > 0 ? `Reenviar link (${cooldown}s)` : "Reenviar link"}
                    </Button>
                    <Button onClick={closeForgot} className="bg-primary text-primary-foreground hover:bg-primary/90">Voltar para entrar</Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={sendReset} className="flex flex-col gap-3 mt-3">
                  <p className="text-sm text-muted-foreground">
                    Digite o e-mail da sua conta. Vamos enviar um link para criar uma nova senha.
                  </p>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 pl-9 bg-input border-border" placeholder="voce@email.com" />
                  </div>
                  <Button type="submit" disabled={busy} className="h-11 bg-primary text-primary-foreground hover:bg-primary/90 font-medium">
                    {busy ? "Enviando…" : "Enviar link"}
                  </Button>
                  <Button type="button" onClick={closeForgot} variant="ghost" className="text-muted-foreground">Voltar</Button>
                </form>
              )}
            </div>
          ) : (
          <>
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
            {mode === "signin" && (
              <Button variant="link" type="button" onClick={() => setForgotOpen(true)} className="self-end text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
                Esqueci minha senha
              </Button>
            )}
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
          </>
          )}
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
