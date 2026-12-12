const cacheName = "trainlog-static-v2";
const assets = [
  "/offline.html",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/gym.webp",
  "/manifest.webmanifest",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("trainlog-static-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Never cache authenticated HTML, API responses, photos or Next.js RSC data.
  if (req.mode === "navigate" && url.pathname === "/") {
    e.respondWith(
      fetch(req).catch(
        async () => (await caches.match("/offline.html")) || Response.error(),
      ),
    );
    return;
  }
  if (!url.search && assets.includes(url.pathname)) {
    e.respondWith(
      fetch(req).catch(
        async () => (await caches.match(req)) || Response.error(),
      ),
    );
  }
});
