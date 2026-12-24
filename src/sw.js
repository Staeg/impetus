/**
 * Lets the game open without a connection after the first visit. The build fills in the version and the file list.
 * The page itself is always asked for fresh, so an update shows at once. Its files have unique names, so they come from the cache.
 * A new worker waits until no page uses the old files.
 */
const CACHE = "impetus-__VERSION__", FILES = [/* files */];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: f.endsWith(".html") ? "reload" : "default" }))))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("impetus-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(e.request.mode === "navigate"
    ? fetch(e.request, { cache: "no-cache" }).catch(() => caches.match("index.html", { cacheName: CACHE }).then((r) => r ?? Response.error()))
    : caches.match(e.request, { cacheName: CACHE }).then((r) => r ?? fetch(e.request)));
});
