// Baskit's service worker: only for push notifications. It has no fetch
// handler, so pages and data load from the network as without it.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Baskit", {
      body: data.body || "",
      icon: "/icons/Icon-192.png",
      badge: "/icons/Icon-192.png",
      // One Baskit notification at a time: a newer one replaces it.
      tag: "baskit",
      data: { url: data.url || "/" },
    }),
  );
});

// A tap opens Baskit on the page the notification is about.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.location.origin));
      if (open) return open.navigate(url).then((w) => (w || open).focus());
      return self.clients.openWindow(url);
    }),
  );
});
