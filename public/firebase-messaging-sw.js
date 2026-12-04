/* eslint-disable no-undef */
// Service Worker dedicated to Firebase Cloud Messaging (Web Push) for Armá Partido.
// Runs under its own scope (/firebase-cloud-messaging-push-scope) alongside the PWA Workbox SW.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = {
      notification: {
        title: 'Armá Partido',
        body: event.data.text(),
      },
    };
  }

  const notificationData = payload.notification || {};
  const data = payload.data || {};
  const title = notificationData.title || data.title || 'Armá Partido';
  const body =
    notificationData.body ||
    data.body ||
    'Tenés una nueva actualización de partido o invitación.';
  const icon = notificationData.icon || '/pwa-192x192.png';
  const badge = notificationData.badge || '/pwa-192x192.png';
  // Etiqueta = id del aviso (viene en data.tag y en notification.tag): un mismo aviso nunca se ve dos veces.
  const tag = data.tag || notificationData.tag || data.eventType || 'armapartido-push';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      data: {
        url: data.url || (data.tab ? `/?tab=${encodeURIComponent(data.tab)}${data.clubId ? `&clubId=${encodeURIComponent(data.clubId)}` : ''}${data.searchId ? `&invite=${encodeURIComponent(data.searchId)}` : ''}` : '/'),
        clubId: data.clubId || '',
        searchId: data.searchId || '',
        eventType: data.eventType || '',
        tab: data.tab || 'notifications',
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  // La app abierta (aunque esté en segundo plano) la controla el service worker de la PWA, no este: client.navigate()
  // falla con un cliente que no controla este service worker, y antes el toque solo traía la app al frente en la
  // pantalla en que estaba (04/12/2026, iPhone de Ber). Ahora se le pasa el destino por mensaje y la app lo abre
  // (App.tsx, 'armapartido:abrir'). Si la app no está abierta, se abre directo en el destino.
  const absolute = new URL(targetUrl, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      const client = clientList.find((c) => new URL(c.url).origin === self.location.origin);
      if (client) {
        client.postMessage({ type: 'armapartido:abrir', url: absolute });
        if ('focus' in client) await client.focus().catch(() => undefined);
        return client;
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absolute);
      }
      return undefined;
    })
  );
});
