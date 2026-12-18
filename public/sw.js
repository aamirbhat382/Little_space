const CACHE = "little-space-shell-v1";
const SHELL = ["/", "/manifest.webmanifest"];
self.addEventListener("install", (event) => { event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(["/"]))); self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))); self.clients.claim(); });
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/chat")) return;
  event.respondWith(fetch(event.request).then((response) => { if (response.ok && url.pathname === "/") { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put("/", copy)); } return response; }).catch(async () => (await caches.match(event.request)) || (await caches.match("/"))));
});
