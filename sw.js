const CACHE = "mi-pastillero-shell-v6.1";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css?v=6.1",
  "./app.js?v=6.1",
  "./manifest.webmanifest",
  "./icons/icon-192.png?v=6.1",
  "./icons/icon-512.png?v=6.1",
  "./icons/icon-maskable-512.png?v=6.1",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Red primero para recibir versiones nuevas; caché como respaldo sin conexión.
// Solo se intercepta lo propio: el servidor de avisos nunca pasa por la caché.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});

// Aviso del servidor: el texto viene en el payload, sin nombres de pastillas.
self.addEventListener("push", (event) => {
  let title = "Mi Pastillero";
  let body = "Es hora de revisar tus pastillas.";
  try {
    const data = event.data ? event.data.json() : null;
    if (data && typeof data.title === "string" && data.title) title = data.title;
    if (data && typeof data.body === "string" && data.body) body = data.body;
  } catch {
    try {
      const text = event.data ? event.data.text() : "";
      if (text) body = text;
    } catch { /* se usa el texto genérico */ }
  }
  const shown = self.registration.showNotification(title, {
    body,
    icon: "icons/icon-192.png?v=6.1",
    badge: "icons/icon-192.png?v=6.1",
    tag: "mi-pastillero",
    renotify: true,
    data: { url: "./index.html" },
  });
  try { event.waitUntil(shown); } catch { /* el aviso ya se pidió mostrar */ }
});

// Si el navegador renueva la suscripción, se recrea con la misma clave.
// Al abrir la app, el cliente detecta el endpoint nuevo y lo registra.
self.addEventListener("pushsubscriptionchange", (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(
    self.registration.pushManager.subscribe(options).catch(() => { /* la app lo revisa al abrir */ })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow("./index.html");
    })
  );
});
