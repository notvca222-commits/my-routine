/* My Routine Service Worker — Web Push & Local Device Test Notifications */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (payload && payload.type === 'LOCAL_TEST_NOTIFICATION') {
    event.waitUntil(
      self.registration.showNotification(payload.title || 'ทดสอบแจ้งเตือน My Routine', {
        body: payload.body || 'ระบบแจ้งเตือนบนอุปกรณ์นี้ทำงานได้ปกติแล้ว!',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: payload.tag || 'my-routine-local-test',
        renotify: true,
        vibrate: [200, 100, 200],
        data: { url: payload.url || '/today' },
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'My Routine แจ้งเตือน',
    body: 'ถึงเวลาทำกิจวัตรตามตารางแล้ว!',
    url: '/today',
    tag: 'my-routine-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'my-routine-reminder',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/today',
      routineId: data.routineId,
      logDate: data.logDate,
    },
    actions: [{ action: 'open', title: 'เปิดเช็กตาราง' }],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/today';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
