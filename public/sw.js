const CACHE = "little-space-shell-v3";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/chat")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && (url.pathname === "/" || url.pathname === "/manifest.webmanifest")) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(async () => (await caches.match(event.request)) || (await caches.match("/")))
  );
});

async function readPushCover() {
  try {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("little-space-local");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!db.objectStoreNames.contains("keys")) {
      db.close();
      return null;
    }
    const value = await new Promise((resolve) => {
      const tx = db.transaction("keys", "readonly");
      const req = tx.objectStore("keys").get("ls-push-cover");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (value && typeof value.title === "string" && typeof value.body === "string") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let payload = {};
      try {
        payload = event.data ? event.data.json() : {};
      } catch {
        payload = {};
      }

      const isCall = payload && payload.type === "incoming-call";

      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      const hasVisibleClient = windowClients.some(
        (client) => client.visibilityState === "visible" && client.focused
      );

      for (const client of windowClients) {
        client.postMessage({
          type: isCall ? "ls-call-received" : "ls-push-received",
        });
      }

      if (hasVisibleClient) {
        return;
      }

      const cover = await readPushCover();
      const title = (cover && cover.title) || "Little Space";
      const isDisguised = Boolean(cover && cover.title && cover.title !== "Little Space");
      const body = isCall
        ? isDisguised
          ? cover.body || "Pending sync alert."
          : "Incoming private call."
        : (cover && cover.body) || "You have a new note waiting.";

      // Never include message plaintext or sender identity in push notifications.
      await self.registration.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: isCall ? "little-space-call" : "little-space-new-note",
        renotify: true,
        data: { url: "/" },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.focus();
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })()
  );
});
