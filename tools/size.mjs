/** Fails when the built game is larger than its budget: 1 MB compressed for everything, 450 KB before the menu shows. */
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
const files = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.endsWith(".woff")).map((f) => { const d = readFileSync(`${f.parentPath}/${f.name}`); return { name: f.name, kb: (f.name.endsWith("woff2") ? d.length : gzipSync(d).length) / 1024 }; });
const sum = (l) => l.reduce((n, f) => n + f.kb, 0), html = readFileSync("dist/index.html", "utf8");
const all = sum(files), first = sum(files.filter((f) => f.name === "index.html" || html.includes(f.name)));
export const ok = all <= 1024 && first <= 450, text = `${all.toFixed(0)} KB in all, ${first.toFixed(0)} KB of page, code and styles before the menu`;
if (process.argv[1]?.endsWith("size.mjs")) { console.log(`${ok ? "Within" : "Over"} budget: ${text}`); process.exit(ok ? 0 : 1); }
