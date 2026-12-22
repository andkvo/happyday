self.addEventListener('push', event => {
  let message = { title: 'Happyday', body: 'Your daily checklist is waiting.' };
  try { message = { ...message, ...event.data.json() }; } catch {}
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body, icon: '/icon.png', badge: '/icon.png', data: { url: '/' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(window => new URL(window.url).origin === self.location.origin);
    return existing ? existing.focus() : clients.openWindow('/');
  }));
});
