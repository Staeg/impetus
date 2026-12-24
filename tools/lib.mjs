/** Serves the built page compressed, as GitHub Pages does, and opens it in the installed Chrome. */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";

const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", woff2: "font/woff2", woff: "font/woff", webmanifest: "application/manifest+json", svg: "image/svg+xml", png: "image/png" };
const packed = new Map();
/** Changes a served file, or puts it back. */
export const patch = (file, change) => (change ? packed.set(`dist/${file}`, gzipSync(change(readFileSync(`dist/${file}`, "utf8")))) : packed.delete(`dist/${file}`));
export function serve(port) {
  return new Promise((ok) => {
    const s = createServer((q, r) => {
      const path = q.url.split("?")[0], f = "dist" + (path === "/" ? "/index.html" : path);
      if (f.includes("..") || !existsSync(f)) { r.writeHead(404).end(); return; }
      const font = f.includes(".woff");
      if (!packed.has(f)) packed.set(f, font ? readFileSync(f) : gzipSync(readFileSync(f)));
      r.writeHead(200, { "Content-Type": TYPES[f.split(".").pop()] ?? "application/octet-stream", ...(font ? {} : { "Content-Encoding": "gzip" }) });
      r.end(packed.get(f));
    }).listen(port, "localhost", () => ok(s));
  });
}
export const launch = () => chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
export const idle = (page) => page.waitForFunction(() => impetus.idle() && !impetus.app.sending, null, { timeout: 60000 });
