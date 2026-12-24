import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Writes the offline worker with the list of everything in this build. */
const offline = (): Plugin => ({
  name: "offline", apply: "build",
  closeBundle() {
    const files = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/\.woff$|^sw\.js$/.test(f.name)).map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/")).sort();
    const hash = createHash("sha256");
    for (const f of files) hash.update(f).update(readFileSync(f));
    writeFileSync("dist/sw.js", readFileSync("src/sw.js", "utf8").replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("[/* files */]", JSON.stringify(files.map((f) => f.slice("dist/".length)))));
  },
});

// Relative base: the same build works at /impetus/ on GitHub Pages and locally.
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  worker: { format: "es" },
  plugins: [offline()],
});
