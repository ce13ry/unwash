// Shows daily reminders. It has no fetch handler or cache, so pages always
// come from the network.
self.addEventListener('push', (event) => {
  let body = "Don't forget your daily lesson.";
  try {
    const message = event.data.json();
    if (typeof message.body === 'string' && message.body) body = message.body;
  } catch {
    // Browsers can cancel a subscription that shows nothing for a push.
  }
  event.waitUntil(
    self.registration.showNotification('Unwash', {
      body,
      icon: '/icon-192.png',
      tag: 'daily-reminder',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      // An open window keeps its page, so unsaved lesson progress survives.
      .then(([open]) =>
        open ? open.focus() : self.clients.openWindow('/home'),
      ),
  );
});
