// The Flutter app that Baskit replaced may have installed a service worker
// under this name, which would keep serving the old app from its cache. The
// browser checks this file on every visit; this version takes its place,
// empties those caches, removes itself and reloads the open pages.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
    })(),
  );
});
