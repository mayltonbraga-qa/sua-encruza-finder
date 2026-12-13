import fs from "node:fs";
import path from "node:path";
import { APP_VERSION } from "../src/lib/version.ts";
import { SHARE_IMAGE, SITE_URL } from "../src/lib/site.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

// ---------- contrast, computed from the real stylesheet ----------
const css = read("src/styles.css");
const declarations = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const lightBlock = css.slice(css.indexOf("/* Pedra quente */"), css.indexOf("@media (prefers-color-scheme: dark) {"));
const darkBlock = css.slice(css.indexOf("@media (prefers-color-scheme: dark) {"));
const light = declarations(lightBlock);
const dark = { ...light, ...declarations(darkBlock) };
const resolve = (vars: Record<string, string>, name: string): string => {
  let v = vars[name];
  for (let i = 0; i < 5 && v?.startsWith("var("); i++) v = vars[v.slice(6, -1)];
  return v;
};
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const [mode, vars] of [["claro", light], ["escuro", dark]] as const) {
  const bg = resolve(vars, "background"), card = resolve(vars, "surface");
  const pairs: [string, string, string][] = [
    ["texto principal", resolve(vars, "text"), bg],
    ["cinza secundário / página", resolve(vars, "muted-foreground"), bg],
    ["cinza secundário / cartão", resolve(vars, "muted-foreground"), card],
    ["'Baixo' / página", resolve(vars, "success-fg"), bg],
    ["'Baixo' / cartão", resolve(vars, "success-fg"), card],
    ["'Médio' / página", resolve(vars, "warning-fg"), bg],
    ["'Médio' / cartão", resolve(vars, "warning-fg"), card],
    ["'Alto' / página", resolve(vars, "danger-fg"), bg],
    ["'Alto' / cartão", resolve(vars, "danger-fg"), card],
    ["botão", resolve(vars, "primary-foreground"), resolve(vars, "primary")],
  ];
  const low = pairs.filter(([, fg, b]) => ratio(fg, b) < 4.5).map(([n, fg, b]) => `${n} ${ratio(fg, b).toFixed(2)}`);
  check(`contraste ${mode}: todos os textos pequenos >= 4.5:1`, low, []);
}
const sheet = read("src/components/PlaceSheet.tsx");
check("movement label uses the readable text colors", [sheet.includes('baixa: "text-success-fg"'), sheet.includes('media: "text-warning-fg"'), sheet.includes('alta: "text-danger-fg"')], [true, true, true]);
check("stars and tinted icons keep the palette colors (non-text)", read("src/components/RatingSection.tsx").includes("fill-warning text-warning"), true);

// ---------- share preview ----------
const home = read("src/routes/index.tsx");
check("site address is absolute https", [SITE_URL.startsWith("https://"), SHARE_IMAGE], [true, `${SITE_URL}/og-image.png`]);
check("preview uses our image for og and twitter, big card, with size and alt text",
  [home.includes('property: "og:image", content: SHARE_IMAGE'), home.includes('name: "twitter:image", content: SHARE_IMAGE'), home.includes("summary_large_image"), home.includes('"og:image:width", content: "1200"'), home.includes('"og:image:height", content: "630"'), home.includes("og:image:alt")],
  [true, true, true, true, true, true]);
check("the old Lovable screenshot is gone", home.includes("r2.dev"), false);
const b = fs.readFileSync(path.join(root, "public/og-image.png"));
check("share image is 1200x630 and light enough for WhatsApp (<300 KB)", [`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, b.length < 300_000], ["1200x630", true]);

// ---------- one real <h1> on the home page ----------
check("home has exactly one h1 (for screen readers)", [(home.match(/<h1\b/g) ?? []).length, home.includes('<h1 className="sr-only">')], [1, true]);

// ---------- the usability script ----------
const doc = read("docs/roteiro-teste-usabilidade.md");
check("script is for the current version", doc.includes(`**v${APP_VERSION}**`), true);
check("script has 16 tasks T1..T16", Array.from({ length: 16 }, (_, i) => doc.includes(`**T${i + 1}.`)).every(Boolean), true);
check("script ties tasks to the defects found before", ["QA-01", "QA-02", "QA-03", "N1", "N2", "N3", "N6"].every((id) => doc.includes(id)), true);
check("script has the 10 SUS statements and the scoring rule", [(doc.match(/^\d+\. (Acho|Achei|Senti|Precisei)/gm) ?? []).length, doc.includes("multiplique por 2,5")], [10, true]);
check("script warns about isolated places", doc.includes("Não mande ninguém a locais isolados"), true);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
