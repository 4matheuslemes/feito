self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let title = "Feito";
  let body = "Você tem itens para hoje.";
  let url = "/";

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.title === "string" && parsed.title.trim() !== "") {
          title = parsed.title.trim();
        }
        if (typeof parsed.body === "string" && parsed.body.trim() !== "") {
          body = parsed.body.trim();
        }
        if (typeof parsed.url === "string" && parsed.url.trim() !== "") {
          url = parsed.url.trim();
        }
      }
    } catch {
      // Mantém os valores padrão caso o payload não seja JSON válido.
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        for (const client of clientList) {
          if (
            client.url.startsWith(self.location.origin) &&
            "focus" in client
          ) {
            if ("navigate" in client && client.url !== targetUrl) {
              try {
                await client.navigate(targetUrl);
              } catch {
                // Se não puder navegar, apenas foca a janela existente.
              }
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
