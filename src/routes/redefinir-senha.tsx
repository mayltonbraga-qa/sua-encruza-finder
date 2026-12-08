import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { describeAuthError, validateNewPassword } from "@/lib/auth-messages";
import { toast } from "sonner";
import { Loader2, Lock } from "lucide-react";

export const Route = createFileRoute("/redefinir-senha")({
  head: () => ({
    meta: [
      { name: "description", content: "Crie uma nova senha para sua conta no Sua Encruza." },
      { property: "og:title", content: "Nova senha — Sua Encruza" },
      { property: "og:description", content: "Crie uma nova senha para sua conta no Sua Encruza." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Nova senha — Sua Encruza" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    // The link in the e-mail is turned into a temporary session in the background.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (alive && (event === "PASSWORD_RECOVERY" || session)) setStatus("ready");
    });
    supabase.auth.getSession().then(({ data: s }) => {
      if (alive && s.session) setStatus("ready");
    });
    // If nothing shows up shortly, the link was opened without a valid session (expired / already used).
    const t = setTimeout(() => alive && setStatus((cur) => (cur === "checking" ? "invalid" : cur)), 4000);
    return () => {
      alive = false;
      clearTimeout(t);
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateNewPassword(password, confirm);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      const issue = describeAuthError(error.message);
      if (issue.kind === "expired") setStatus("invalid");
      toast.error(issue.message);
      return;
    }
    toast.success("Senha alterada", { description: "Você já está dentro." });
    navigate({ to: "/perfil" });
  }

  return (
    <AppShell hideNav>
      <div className="px-6 pt-[max(env(safe-area-inset-top),2rem)] pb-6 text-center">
        <div className="inline-flex"><Logo size={56} /></div>
        <h1 className="font-display text-3xl text-gold mt-3">Nova senha</h1>
      </div>

      <div className="px-6">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-altar">
          {status === "checking" && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 mx-auto animate-spin text-gold mb-3" /> Verificando o link…
            </div>
          )}

          {status === "invalid" && (
            <div className="text-center">
              <h2 className="font-display text-xl">Link inválido ou expirado</h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Esse link já foi usado ou passou do prazo. Peça um novo em "Esqueci minha senha".
              </p>
              <Button onClick={() => navigate({ to: "/auth" })} className="mt-5 bg-primary text-primary-foreground hover:bg-primary/90">
                Voltar para entrar
              </Button>
            </div>
          )}

          {status === "ready" && (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">Escolha uma nova senha para a sua conta.</p>
              <div>
                <Label className="text-xs text-muted-foreground">Nova senha</Label>
                <div className="relative mt-1">
                  <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pl-9 bg-input border-border" placeholder="Pelo menos 6 caracteres" />
                </div>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Repita a senha</Label>
                <div className="relative mt-1">
                  <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input type="password" required minLength={6} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-11 pl-9 bg-input border-border" />
                </div>
              </div>
              <Button type="submit" disabled={busy} className="h-11 bg-primary text-primary-foreground hover:bg-primary/90 font-medium">
                {busy ? "Salvando…" : "Salvar nova senha"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
