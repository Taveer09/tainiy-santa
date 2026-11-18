self.addEventListener("push", event => {
  let path = "/";
  try {
    const candidate = event.data?.json()?.path;
    if (typeof candidate === "string" && /^\/rooms\/[\da-f-]{36}$/.test(candidate)) path = candidate;
  } catch { /* An empty payload opens the class mailbox. */ }
  event.waitUntil(self.registration.showNotification("Тайный Санта", {
    body: "У тебя новое письмо",
    icon: "/push-icon-192.png",
    tag: "santa-mail:" + path,
    data: { destination: path + "?mail=1" },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.destination ?? "/?mail=1", self.location.origin);
  if (destination.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const samePage = windows.find(client => new URL(client.url).pathname === destination.pathname);
    if (samePage) {
      const navigated = await samePage.navigate(destination.href);
      if (navigated) return navigated.focus();
    }
    return self.clients.openWindow(destination.href);
  })());
});
