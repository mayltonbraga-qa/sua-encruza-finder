// The e-mail link for "esqueci minha senha" brings the user back with `type=recovery` in the
// address (after the #). We remember that at load time, before the login library cleans the
// address, so the app can send the user to the "new password" screen whatever page the link opened.

export function isRecoveryUrl(hash: string, search: string): boolean {
  const re = /(^|[#?&])type=recovery(&|$)/;
  return re.test(hash) || re.test(search);
}

export const startedAsRecovery: boolean =
  typeof window !== "undefined" && isRecoveryUrl(window.location.hash, window.location.search);
