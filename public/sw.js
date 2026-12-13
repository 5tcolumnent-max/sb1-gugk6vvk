/* Rex packaging-only service worker.
   It does not cache anything and does not change any app behaviour:
   every request is passed straight through to the network.
   It exists only so the app meets the installability requirement
   of having a service worker with a fetch handler. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});
