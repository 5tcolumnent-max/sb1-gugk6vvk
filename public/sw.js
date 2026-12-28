/**
 * sw.js — Rex notification path service worker (STAGED DRAFT).
 *
 * STAGED Dec 28, 2026, in
 * `rex-app-wiring-staging/2026-12-28-rex-notification-path/` —
 * NOT MERGED, NOT DEPLOYED, NOT LIVE. Repo path at merge time
 * (Flip's word only): `public/sw.js` in `5tcolumnent-max/sb1-gugk6vvk`.
 *
 * Scope, deliberately minimal: receive Web Push messages sent by
 * the `rex-notify` Supabase Edge Function and turn them into phone
 * notifications; on tap, focus or open the app at the Hub deep link
 * (`/?action=open-hub&hubmsg=<bridge row id>`), where the Hub's
 * existing catch-up machinery speaks the message.
 *
 * What this worker does NOT do:
 * - No fetch caching, no offline mode. This feature doesn't need
 *   them, and a stale-cache worker in a Bolt-managed app is a
 *   hazard, not a help.
 * - No speech. Service workers cannot run speechSynthesis. The
 *   voice plays in the page, after the tap — see README §2.
 * - No polling. Push is the trigger; the worker never wakes on a
 *   timer of its own.
 */

/* A push with no/invalid payload still has to show something —
 * Flip should never get a silent or blank notification. */
self.addEventListener('push', (event) => {
  let payload = { title: 'Rex', body: 'Rex has something to tell you.', url: '/?action=open-hub' };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch (_) {
    try {
      if (event.data) payload.body = event.data.text();
    } catch (_) { /* keep the default body */ }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/assets/rex-paw.svg',
      badge: '/assets/rex-paw.svg',
      tag: 'rex-notify',
      renotify: true,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/?action=open-hub';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => {
        for (const win of windows) {
          if (new URL(win.url).origin === self.location.origin && 'focus' in win) {
            /* An existing Rex tab: focus it and hand it the deep
             * link so SovereignShell can open the Hub in place. */
            win.focus();
            if ('navigate' in win) return win.navigate(target);
            return win;
          }
        }
        return self.clients.openWindow(target);
      })
  );
});

/* Take over promptly on update so a fixed worker is never stuck
 * behind a stale one. Safe here because the worker holds no
 * caches or state worth preserving. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
