import { stripRexCards } from './rexCards';
/**
 * rexNotify.ts — front-end half of the Rex notification path (STAGED DRAFT).
 *
 * STAGED Dec 28, 2026, in
 * `rex-app-wiring-staging/2026-12-28-rex-notification-path/` —
 * NOT MERGED, NOT LIVE. Repo path at merge time (Flip's word only):
 * `src/lib/rexNotify.ts` in `5tcolumnent-max/sb1-gugk6vvk`, against
 * the app exactly as merged through PR #18
 * (main @ 28d96f1259e7404321ff759128ddc50bac45ebf4).
 *
 * What this module does:
 * 1. Registers `public/sw.js` and reports plain capability state —
 *    the toggle in the UI never has to guess why alerts can't work.
 * 2. On Flip's tap (and only on a tap — the browser requires a user
 *    gesture for the permission prompt), requests notification
 *    permission and creates a PushManager subscription with the
 *    project's VAPID public key, then upserts it into the
 *    `push_subscriptions` table (see supabase/sql/). The VAPID
 *    public key is public by design; the private key never comes
 *    near the front end — it lives only in the rex-notify Edge
 *    Function's secrets.
 * 3. Route B complement: while the app is alive and the Hub panel
 *    is closed, a throttled watcher notices fresh Rex/Luna bridge
 *    rows and raises an in-page Notification. This reaches Flip
 *    only while the Rex tab survives in Chrome (see README §2) —
 *    the service-worker push path above is the real phone path.
 *
 * Honest limits, in code as in the README: nothing here can speak
 * while the app is closed, and if the browser has no PushManager
 * (wrong browser, ancient version, site data wiped) the state
 * functions say so instead of pretending alerts are on.
 */

import { supabase } from './supabase';

/**
 * VAPID public key for this project. Generated once at build time
 * (README §5 step 1) and pasted here before merge. Empty string =
 * lane not configured; every entry point below fails honestly in
 * that case rather than subscribing with a placeholder.
 */
export const VAPID_PUBLIC_KEY = 'BCvi0Oer0TLvtKN18LorxEWaR9eVOg8SyS2UsPufzFImX0nacYqOpLwmJQ53jWFBzjXokO5l6_foYrIGHsbbh1U';

export type RexNotifyState =
  | 'unsupported' // no serviceWorker / PushManager / Notification in this browser
  | 'not-configured' // VAPID_PUBLIC_KEY empty — lane not built yet
  | 'default' // supported, permission not yet asked
  | 'denied' // permission blocked in the browser — Flip must un-block in site settings
  | 'granted-not-subscribed' // permission ok, but no live subscription stored
  | 'on'; // permission granted and a subscription is stored for this device

const notifyDb = supabase as unknown as { from: (table: string) => any };

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export function rexNotifySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function registerRexNotifyWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!rexNotifySupported()) return null;
  try {
    return await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' });
  } catch {
    return null;
  }
}

export async function getRexNotifyState(userId: string | null): Promise<RexNotifyState> {
  if (!rexNotifySupported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'not-configured';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'default';
  if (!userId) return 'granted-not-subscribed';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return 'granted-not-subscribed';
  const { data } = await notifyDb
    .from('push_subscriptions')
    .select('id')
    .eq('user_id', userId)
    .eq('endpoint', sub.endpoint)
    .limit(1);
  return data && data.length ? 'on' : 'granted-not-subscribed';
}

/**
 * The one-tap enable flow. MUST be called from Flip's tap handler —
 * Notification.requestPermission() outside a user gesture is
 * ignored or auto-denied by Chrome.
 */
export async function enableRexNotify(userId: string): Promise<RexNotifyState> {
  if (!rexNotifySupported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'not-configured';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return getRexNotifyState(userId);

  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await registerRexNotifyWorker());
  if (!reg) return 'granted-not-subscribed';

  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));

  const json = sub.toJSON();
  const { error } = await notifyDb.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
    },
    { onConflict: 'endpoint' }
  );
  return error ? 'granted-not-subscribed' : 'on';
}

export async function disableRexNotify(userId: string): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    await notifyDb.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
}

// ── Route B complement: in-app watcher ─────────────────────────────
// While SovereignShell is mounted and the Hub panel is CLOSED, poll
// the bridge on a slow timer and raise a Notification for fresh
// non-Flip hub rows. Deliberately dumber than the Hub's own arrival
// machinery: no speech, no queue — the Hub owns speaking when it is
// open, and this watcher stands down the moment it opens (the
// caller stops it) so nothing ever double-fires.

export interface RexNotifyWatcher {
  stop: () => void;
}

export function startRexNotifyWatcher(opts: {
  intervalMs?: number;
  onArrive?: (count: number) => void;
}): RexNotifyWatcher {
  const intervalMs = opts.intervalMs ?? 30_000;
  let stopped = false;
  let seen: Set<string> | null = null; // null until the baseline load

  const load = async () => {
    if (stopped) return;
    const { data, error } = await notifyDb
      .from('bridge_notes')
      .select('id, author, title, body')
      .like('note_key', 'hub:%')
      .order('created_at', { ascending: false })
      .limit(20);
    if (stopped || error || !data) return;
    const rows = data as { id: string; author: string; title: string; body: string }[];
    if (seen === null) {
      seen = new Set(rows.map((r) => r.id)); // baseline: never notify history
      return;
    }
    const fresh = rows.filter((r) => !seen!.has(r.id) && r.author !== 'flip');
    rows.forEach((r) => seen!.add(r.id));
    if (!fresh.length) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const latest = fresh[0];
      const lane = latest.author === 'nori'
        ? 'Nori'
        : (latest.title.startsWith('hub:') ? latest.title.slice(4) : 'Luna');
      new Notification(lane, {
        body: (stripRexCards(latest.body) || latest.body).slice(0, 120),
        icon: `${import.meta.env.BASE_URL}assets/rex-paw.svg`,
        tag: 'rex-notify',
      });
    }
    opts.onArrive?.(fresh.length);
  };

  load();
  const timer = window.setInterval(load, intervalMs);
  return {
    stop: () => {
      stopped = true;
      window.clearInterval(timer);
    },
  };
}
