// Notificações push do PetCadernex (carregado pelo service worker do PWA)
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  const titulo = d.title || "PetCadernex";
  event.waitUntil(self.registration.showNotification(titulo, {
    body: d.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    vibrate: [180, 90, 220],          // vibração em "au-au"
    requireInteraction: titulo.indexOf("Novo pedido") >= 0,
    data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const janelas = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of janelas) {
      if (new URL(w.url).origin === self.location.origin && "focus" in w) {
        try { await w.navigate(url); } catch (e) { /* ignore */ }
        return w.focus();
      }
    }
    return clients.openWindow(url);
  })());
});
