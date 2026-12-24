import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Flag, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, cleanComment, isValidStars, summarize, type RatingRow } from "@/lib/ratings";
import { clearDraft, loadDraft, saveDraft, tabStorage } from "@/lib/login-return";
import { toastRemoved } from "@/lib/undo-toast";

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          style={{ width: size, height: size }}
          className={n <= Math.round(value) ? "fill-warning text-warning" : "text-muted-foreground/50"}
        />
      ))}
    </span>
  );
}

export function RatingSection({ osmNodeId, onLogin }: { osmNodeId: number; onLogin: () => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RatingRow[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [mine, setMine] = useState<{ id: string; rating: number; comment: string | null } | null>(null);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // Public list never includes author ids; the user's own rating is fetched separately.
    const [{ data: sess }, { data: pub }] = await Promise.all([
      supabase.auth.getSession(),
      supabase.rpc("get_public_ratings", { _osm_node_id: osmNodeId }),
    ]);
    const uid = sess.session?.user.id ?? null;
    let own: { id: string; rating: number; comment: string | null } | null = null;
    if (uid) {
      const { data } = await supabase
        .from("ratings")
        .select("id, rating, comment")
        .eq("osm_node_id", osmNodeId)
        .eq("user_id", uid)
        .maybeSingle();
      own = data ?? null;
    }
    return { uid, pub: (pub ?? []) as RatingRow[], own };
  }, [osmNodeId]);

  const [authTick, setAuthTick] = useState(0);
  const userIdRef = useRef<string | null>(null);
  useEffect(() => { userIdRef.current = userId; }, [userId]);
  useEffect(() => {
    // SIGNED_IN also fires when the tab gets focus again: only another person reloads the form.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      if ((session?.user.id ?? null) !== userIdRef.current) setAuthTick((n) => n + 1);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setRows([]);
    setMine(null);
    setStars(0);
    setText("");
    // What a visitor wrote before going to sign in comes back, open and ready to send.
    const restoreDraft = () => {
      const draft = loadDraft(tabStorage(), osmNodeId);
      if (!draft) return;
      setStars(draft.stars);
      setText(draft.text);
      setOpen(true);
    };
    load()
      .then(({ uid, pub, own }) => {
        if (cancelled) return;
        setUserId(uid);
        setRows(pub);
        setMine(own);
        setStars(own?.rating ?? 0);
        setText(own?.comment ?? "");
        restoreDraft();
      })
      .catch(async () => {
        // The ratings request failed, but we still must know whether the user is signed in.
        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        setUserId(data.session?.user.id ?? null);
        restoreDraft();
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, authTick, osmNodeId]);

  // Visitors only: signing in leaves this screen (and Google reloads the app).
  useEffect(() => {
    if (loading || userId) return;
    saveDraft(tabStorage(), { osmNodeId, stars, text });
  }, [loading, userId, osmNodeId, stars, text]);

  async function refresh() {
    const { uid, pub, own } = await load();
    setUserId(uid);
    setRows(pub);
    setMine(own);
  }

  async function save() {
    if (!userId) {
      toast.error("Entre para avaliar", { action: { label: "Entrar", onClick: onLogin } });
      return;
    }
    if (!isValidStars(stars)) {
      toast.error("Escolha de 1 a 5 estrelas");
      return;
    }
    setBusy(true);
    try {
      const comment = cleanComment(text);
      const { error } = mine
        ? await supabase.from("ratings").update({ rating: stars, comment }).eq("id", mine.id)
        : await supabase.from("ratings").insert({ user_id: userId, osm_node_id: osmNodeId, rating: stars, comment });
      if (error) throw error;
      clearDraft(tabStorage());
      toast.success(mine ? "Avaliação atualizada" : "Obrigado pela avaliação");
      await refresh();
    } catch {
      toast.error("Não foi possível salvar a avaliação");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!mine) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("ratings").delete().eq("id", mine.id).select("*");
      const removed = data?.[0];
      if (error || !removed) throw error ?? new Error("Rating removal was not confirmed");
      clearDraft(tabStorage());
      setStars(0);
      setText("");
      toastRemoved("Avaliação removida", async () => {
        const { error: failed } = await supabase.from("ratings").insert(removed);
        if (failed) throw failed;
        setStars(removed.rating);
        setText(removed.comment ?? "");
        await refresh();
      });
      await refresh();
    } catch {
      toast.error("Não foi possível remover");
    } finally {
      setBusy(false);
    }
  }

  async function report(ratingId: string) {
    if (!userId) {
      toast.error("Entre para denunciar", { action: { label: "Entrar", onClick: onLogin } });
      return;
    }
    const { error } = await supabase
      .from("rating_reports")
      .insert({ rating_id: ratingId, reporter_id: userId, reason: "inappropriate" });
    if (error && error.code !== "23505") {
      toast.error("Não foi possível enviar a denúncia");
      return;
    }
    toast.success("Denúncia enviada", { description: "Vamos analisar o comentário." });
  }

  const { count, average } = summarize(rows);
  const commentCount = rows.filter((r) => r.comment?.trim()).length;
  const comments = rows.filter((r) => r.comment && r.id !== mine?.id).slice(0, 5);

  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group mx-5 mt-5 rounded-lg border border-border bg-secondary/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>Comentários ({commentCount})</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-3 pb-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Avaliações</div>
        {average != null && (
          <div className="flex items-center gap-1.5 text-sm">
            <Stars value={average} />
            <span className="font-display text-gold">{average.toFixed(1)}</span>
            <span className="text-xs text-muted-foreground">({count})</span>
          </div>
        )}
      </div>

      {!loading && count === 0 && (
        <p className="text-xs text-muted-foreground mb-3">Ninguém avaliou este lugar ainda. Seja o primeiro.</p>
      )}

      {/* own rating */}
      <div className="rounded-lg border border-border bg-secondary/40 p-3">
        <div className="text-xs text-muted-foreground mb-2">
          {mine ? "Sua avaliação" : "Como foi este lugar para você?"}
        </div>
        <div className="flex gap-1 mb-2" role="radiogroup" aria-label="Sua nota">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
              onClick={() => setStars(n)}
              className="p-0.5"
            >
              <Star className={`h-7 w-7 transition ${n <= stars ? "fill-warning text-warning" : "text-muted-foreground/50"}`} />
            </button>
          ))}
        </div>
        <Textarea
          value={text}
          maxLength={COMMENT_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="Comentário opcional (acesso, movimento, segurança…)"
          className="min-h-[64px] text-sm bg-background"
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-[11px] text-muted-foreground">{text.length}/{COMMENT_MAX}</span>
          <div className="flex items-center gap-2">
            {mine && (
              <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={busy} className="text-muted-foreground">
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Remover
              </Button>
            )}
            {loading ? (
              <Button type="button" size="sm" disabled className="bg-primary text-primary-foreground">
                Carregando…
              </Button>
            ) : userId ? (
              <Button type="button" size="sm" onClick={save} disabled={busy || stars === 0} className="bg-primary text-primary-foreground hover:bg-primary/90">
                {mine ? "Atualizar" : "Enviar"}
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={onLogin} className="bg-primary text-primary-foreground hover:bg-primary/90">
                Entrar para avaliar
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* others' comments (anonymous) */}
      {comments.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {comments.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <Stars value={r.rating} size={12} />
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  {new Date(r.created_at).toLocaleDateString("pt-BR")}
                  <button type="button" onClick={() => report(r.id)} aria-label="Denunciar comentário" className="hover:text-foreground">
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-sm mt-1.5 whitespace-pre-line break-words">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
      </div>
    </details>
  );
}
