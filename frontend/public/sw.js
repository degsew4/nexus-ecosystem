/* Minimal service worker — enables PWA install + light offline shell caching. */
const CACHE = "ayine-v1";
const ASSETS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // Never cache API calls or non-GET — always go to network
  if (req.method !== "GET" || req.url.includes("/api/")) return;
  e.respondWith(
    fetch(req).catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
  );
});
