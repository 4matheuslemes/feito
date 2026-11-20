self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

async function applySwBadge(badge) {
  if (badge === null) return;
  try {
    const nav = self.navigator;
    if (!nav) return;
    if (
      badge > 0 &&
      "setAppBadge" in nav &&
      typeof nav.setAppBadge === "function"
    ) {
      await nav.setAppBadge(badge);
    } else if (
      badge === 0 &&
      "clearAppBadge" in nav &&
      typeof nav.clearAppBadge === "function"
    ) {
      await nav.clearAppBadge();
    }
  } catch {
    // Nunca impede a exibição da notificação caso o selo falhe.
  }
}

self.addEventListener("push", (event) => {
  let title = "Feito";
  let body = "Você tem itens para hoje.";
  let url = "/";
  let badge = null;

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
        if (
          typeof parsed.badge === "number" &&
          Number.isInteger(parsed.badge) &&
          parsed.badge >= 0
        ) {
          badge = parsed.badge;
        }
      }
    } catch {
      // Mantém os valores padrão caso o payload não seja JSON válido.
    }
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon: "/icons/icon-192.png",
        data: { url },
      }),
      applySwBadge(badge),
    ]),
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
