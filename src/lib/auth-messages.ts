// Pure helpers for the sign-up / sign-in screen (no framework, no network).

export type AuthKind = "unconfirmed" | "invalid" | "exists" | "rate" | "weak" | "same" | "expired" | "email" | "network" | "other";
export interface AuthIssue {
  kind: AuthKind;
  message: string; // Portuguese, ready to show
}

/** Turns the (English) error text from the login service into something the user can act on. */
export function describeAuthError(raw?: string): AuthIssue {
  const m = (raw ?? "").toLowerCase();
  if (m.includes("email not confirmed"))
    return { kind: "unconfirmed", message: "Confirme seu e-mail antes de entrar. Procure o link que enviamos." };
  // Must come before the generic "is invalid" check below ("Email link is invalid or has expired").
  if (m.includes("expired") || m.includes("session missing") || m.includes("otp_expired"))
    return { kind: "expired", message: "O link expirou ou já foi usado. Peça um novo." };
  if (m.includes("should be different from the old password"))
    return { kind: "same", message: "Escolha uma senha diferente da anterior." };
  if (m.includes("invalid login credentials")) return { kind: "invalid", message: "E-mail ou senha incorretos." };
  if (m.includes("already registered") || m.includes("already been registered"))
    return { kind: "exists", message: "Este e-mail já tem cadastro. Tente entrar." };
  if (m.includes("rate limit") || m.includes("only request this after") || m.includes("too many"))
    return { kind: "rate", message: "Muitas tentativas. Aguarde um minuto e tente de novo." };
  if (m.includes("password") && (m.includes("at least") || m.includes("weak") || m.includes("short")))
    return { kind: "weak", message: "A senha é curta ou fraca. Use pelo menos 6 caracteres." };
  if (m.includes("unable to validate email") || m.includes("is invalid") || m.includes("invalid email"))
    return { kind: "email", message: "Esse e-mail não parece válido." };
  if (m.includes("failed to fetch") || m.includes("network"))
    return { kind: "network", message: "Sem conexão. Verifique a internet e tente de novo." };
  return { kind: "other", message: raw?.trim() ? raw.trim() : "Não foi possível entrar." };
}

/**
 * What happened after a sign-up request:
 *  - "signed-in":     the account is active and the user is logged in
 *  - "confirm-email": the account exists but the e-mail still has to be confirmed (no session yet)
 *  - "exists":        that e-mail already had an account (the service answers "success" without a
 *                     session and with an empty identities list, to avoid revealing who is registered)
 */
export function signupOutcome(d: {
  session: unknown | null;
  user: { identities?: unknown[] | null } | null;
}): "signed-in" | "confirm-email" | "exists" {
  if (d.session) return "signed-in";
  if (d.user && Array.isArray(d.user.identities) && d.user.identities.length === 0) return "exists";
  return "confirm-email";
}

export const MIN_PASSWORD = 6;

/** Checks the "new password" form. Returns the message to show, or null when it is fine. */
export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (password !== confirm) return "As senhas não são iguais.";
  return null;
}
