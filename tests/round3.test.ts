import { describeAuthError, validateNewPassword } from "../src/lib/auth-messages.ts";
import { isRecoveryUrl } from "../src/lib/recovery.ts";
import { SPLASH_MAX_MS, SPLASH_MIN_MS, splashDone } from "../src/lib/splash.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---- password recovery: messages
check("expired link is 'expired', NOT 'invalid e-mail' (order matters)", describeAuthError("Email link is invalid or has expired").kind, "expired");
check("other expiry texts", [describeAuthError("Auth session missing!").kind, describeAuthError("otp_expired").kind, describeAuthError("Token has expired or is invalid").kind], ["expired", "expired", "expired"]);
check("same password", describeAuthError("New password should be different from the old password.").kind, "same");
check("a real invalid e-mail still says so", describeAuthError('Email address "x" is invalid').kind, "email");
check("earlier messages unchanged", [describeAuthError("Email not confirmed").kind, describeAuthError("Invalid login credentials").kind, describeAuthError("Password should be at least 6 characters.").kind], ["unconfirmed", "invalid", "weak"]);

// ---- new-password form
check("too short", validateNewPassword("12345", "12345") !== null, true);
check("mismatch", validateNewPassword("abcdef", "abcdeg") !== null, true);
check("ok", validateNewPassword("abcdef", "abcdef"), null);
check("empty", validateNewPassword("", "") !== null, true);

// ---- recovery link detection (the part of the address the e-mail link brings back)
check("recovery in the hash", isRecoveryUrl("#access_token=abc&expires_in=3600&refresh_token=x&token_type=bearer&type=recovery", ""), true);
check("recovery first / last in the hash", [isRecoveryUrl("#type=recovery&access_token=a", ""), isRecoveryUrl("#a=1&type=recovery", "")], [true, true]);
check("recovery in the query string", isRecoveryUrl("", "?type=recovery&code=abc"), true);
check("sign-up confirmation is NOT a recovery", [isRecoveryUrl("#access_token=a&type=signup", ""), isRecoveryUrl("", "")], [false, false]);
check("look-alike does not match", isRecoveryUrl("#mytype=recovery", ""), false);

// ---- opening screen
check("never before the minimum (no flash)", splashDone({ minElapsed: false, maxElapsed: false, hasCenter: true, geoConsent: "granted" }), false);
check("always after the maximum (slow GPS never traps the user)", splashDone({ minElapsed: true, maxElapsed: true, hasCenter: false, geoConsent: "granted" }), true);
check("GPS allowed, no position yet -> keep waiting", splashDone({ minElapsed: true, maxElapsed: false, hasCenter: false, geoConsent: "granted" }), false);
check("GPS allowed and position ready -> done", splashDone({ minElapsed: true, maxElapsed: false, hasCenter: true, geoConsent: "granted" }), true);
check("not waiting for GPS when pending or denied", [splashDone({ minElapsed: true, maxElapsed: false, hasCenter: false, geoConsent: "pending" }), splashDone({ minElapsed: true, maxElapsed: false, hasCenter: false, geoConsent: "denied" })], [true, true]);
check("limits", [SPLASH_MIN_MS, SPLASH_MAX_MS], [600, 2500]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
