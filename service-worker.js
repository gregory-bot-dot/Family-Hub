
self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

// Réception d'une notification push
self.addEventListener("push", event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {
      title: "Family Hub",
      body: event.data ? event.data.text() : "Ton récapitulatif familial est disponible."
    };
  }

  event.waitUntil(
    self.registration.showNotification(
      data.title || "Family Hub",
      {
        body: data.body || "Ton récapitulatif familial est disponible.",
        icon: "./family-hub-icone.png",
        badge: "./family-hub-icone.png",
        tag: "family-hub-daily",
        renotify: false,
        data: {
          url: data.url || "./"
        }
      }
    )
  );
});

// Ouverture de Family Hub au toucher
self.addEventListener("notificationclick", event => {
  event.notification.close();

  const targetUrl = new URL(
    (event.notification.data && event.notification.data.url) || "./",
    self.location.origin
  ).href;

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(windowClients => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          return client.focus();
        }
      }

      return clients.openWindow(targetUrl);
    })
  );
});
