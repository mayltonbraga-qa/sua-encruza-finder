import fs from "node:fs";
import path from "node:path";
import { APP_VERSION, APP_VERSION_LABEL, BUILD_DATE } from "../src/lib/version.ts";

const root = path.resolve(import.meta.dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
let fails = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};

const changelog = read("CHANGELOG.md");
check("version is semver", /^\d+\.\d+\.\d+$/.test(APP_VERSION), true);
check("CHANGELOG current version matches the site", changelog.match(/\*\*Versão atual: v([\d.]+)\*\*/)?.[1], APP_VERSION);
check("CHANGELOG newest section matches the site", changelog.match(/^## v([\d.]+) — /m)?.[1], APP_VERSION);
check("CHANGELOG date matches the site", changelog.includes(`(${BUILD_DATE})`), true);
check("VERSION.txt matches the site", read("VERSION.txt").startsWith(`Sua Encruza v${APP_VERSION}\nData: ${BUILD_DATE}`), true);
check("label shows version and date", APP_VERSION_LABEL, `Sua Encruza v${APP_VERSION} · ${BUILD_DATE}`);

// totals in the table equal the number of listed items
const items = changelog.match(/^- \[(Defeito|Novo|Melhoria)\]/gm)?.length ?? 0;
const total = Number(changelog.match(/\*\*(\d+) alterações\*\*/)?.[1]);
check("CHANGELOG total equals the listed items", items, total);

// the stamp really is in the page: font size 6, at the end of the content, on every screen using AppShell
const shell = read("src/components/AppShell.tsx");
check("stamp: font size 6, uses the label", [shell.includes('fontSize: "6px"'), shell.includes("{APP_VERSION_LABEL}")], [true, true]);
check("stamp sits after the page content", shell.indexOf("{children}") < shell.indexOf("{APP_VERSION_LABEL}"), true);
const rootRoute = read("src/routes/__root.tsx");
check("version also in <html> and <meta>", [rootRoute.includes("data-app-version={APP_VERSION}"), rootRoute.includes('name: "app-version"')], [true, true]);

console.log(fails ? `${fails} FAILED` : "ALL PASSED");
process.exit(fails ? 1 : 0);
