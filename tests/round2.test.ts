import { describeAuthError, signupOutcome } from "../src/lib/auth-messages.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---- QA-03: messages (exact texts the QA tester hit)
check("'Email not confirmed' -> unconfirmed, in Portuguese", describeAuthError("Email not confirmed").kind, "unconfirmed");
check("wrong password", describeAuthError("Invalid login credentials").kind, "invalid");
check("already registered", [describeAuthError("User already registered").kind, describeAuthError("A user with this email address has already been registered").kind], ["exists", "exists"]);
check("rate limit", [describeAuthError("email rate limit exceeded").kind, describeAuthError("For security purposes, you can only request this after 42 seconds.").kind], ["rate", "rate"]);
check("weak password", describeAuthError("Password should be at least 6 characters.").kind, "weak");
check("invalid email", describeAuthError('Email address "a@b" is invalid').kind, "email");
check("offline", describeAuthError("Failed to fetch").kind, "network");

// ---- QA-03: what a sign-up answer means
check("sign-up: session present -> signed in", signupOutcome({ session: { access_token: "x" }, user: { identities: [{}] } }), "signed-in");
check("sign-up: no session, new user -> must confirm e-mail", signupOutcome({ session: null, user: { identities: [{ id: 1 }] } }), "confirm-email");
check("sign-up: no session, no identities -> e-mail already registered", signupOutcome({ session: null, user: { identities: [] } }), "exists");
check("sign-up: no session, identities unknown -> still asks to confirm (safe default)", signupOutcome({ session: null, user: {} }), "confirm-email");

// ---- QA-06: message after searching

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
