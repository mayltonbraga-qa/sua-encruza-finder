import { cleanComment, isValidStars, summarize, COMMENT_MAX } from "../src/lib/ratings.ts";
import { normalizeQuery, recordSearch, HISTORY_KEEP } from "../src/lib/history.ts";

let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---- ratings helpers
check("summarize empty", summarize([]), { count: 0, average: null });
check("summarize avg 1 decimal", summarize([{ rating: 5 }, { rating: 4 }, { rating: 4 }]), { count: 3, average: 4.3 });
check("stars validation", [0, 1, 5, 6, 2.5, NaN].map(isValidStars), [false, true, true, false, false, false]);
check("comment: empty -> null", cleanComment("   \n  "), null);
check("comment: trims + collapses blank lines", cleanComment("  oi\r\n\n\n\nlá  "), "oi\n\nlá");
check("comment: capped", cleanComment("a".repeat(500))!.length, COMMENT_MAX);

// ---- history
check("normalizeQuery", normalizeQuery("  Rua   das  Flores \n 10 "), "Rua das Flores 10");

// Fake supabase client that behaves like the real one: a query ONLY runs when awaited (thenable).
function fakeClient(opts: { user: boolean; oldRows?: { id: string }[] }) {
  const log: string[] = [];
  const builder = (table: string, ops: string[] = [], payload?: unknown): any =>
    new Proxy({}, {
      get(_t, prop: string) {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) => {
            log.push(`${table}:${ops.join(".")}`);
            const isOldSelect = ops[0] === "select";
            resolve({ data: isOldSelect ? (opts.oldRows ?? []) : null, error: null });
          };
        }
        return (...args: unknown[]) => builder(table, [...ops, prop === "insert" ? `insert(${JSON.stringify(args[0])})` : prop], payload);
      },
    });
  const client: any = {
    auth: { getUser: async () => ({ data: { user: opts.user ? { id: "u1" } : null } }) },
    from: (t: string) => builder(t),
  };
  return { client, log };
}

(async () => {
  {
    const { client, log } = fakeClient({ user: true });
    await recordSearch(client, { query: "  Mogi   Guaçu ", lat: -22.36, lng: -46.94 });
    check("logged in: dedupe-delete, insert and prune all actually run",
      [log[0], log[1].startsWith('history:insert({"user_id":"u1","query":"Mogi Guaçu"'), log[2]],
      ["history:delete.eq.eq", true, `history:select.eq.order.range`]);
  }
  {
    const old = Array.from({ length: 3 }, (_, i) => ({ id: `old${i}` }));
    const { client, log } = fakeClient({ user: true, oldRows: old });
    await recordSearch(client, { query: "x", lat: 0, lng: 0 });
    check(`rows beyond ${HISTORY_KEEP} are deleted`, log[log.length - 1], "history:delete.in");
  }
  {
    const { client, log } = fakeClient({ user: false });
    await recordSearch(client, { query: "x", lat: 0, lng: 0 });
    check("logged out: nothing is written", log.length, 0);
  }
  {
    const { client, log } = fakeClient({ user: true });
    await recordSearch(client, { query: "   ", lat: 0, lng: 0 });
    check("blank query ignored", log.length, 0);
  }
  {
    const boom: any = { auth: { getUser: async () => { throw new Error("network"); } }, from: () => { throw new Error("x"); } };
    let threw = false;
    try { await recordSearch(boom, { query: "x", lat: 0, lng: 0 }); } catch { threw = true; }
    check("never throws", threw, false);
  }
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
