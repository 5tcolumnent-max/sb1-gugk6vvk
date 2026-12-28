/**
 * RexNotifyToggle.tsx — "Phone alerts" toggle for the Rex
 * notification path (STAGED DRAFT).
 *
 * STAGED Dec 28, 2026, in
 * `rex-app-wiring-staging/2026-12-28-rex-notification-path/` —
 * NOT MERGED, NOT LIVE. Repo path at merge time (Flip's word
 * only): `src/components/RexNotifyToggle.tsx` in
 * `5tcolumnent-max/sb1-gugk6vvk`.
 *
 * One button + one honest line of state, meant to sit beside the
 * Luna Hub button in SovereignShell. Flip's tap on this button is
 * the user gesture Chrome requires before it will show the
 * notification-permission prompt — that tap cannot be automated
 * or done for him, by browser rule.
 *
 * The state line never overclaims: "on" is shown only when a
 * subscription for this device is actually stored (checked in
 * ../lib/rexNotify), not merely when permission was granted once.
 *
 * Dec 28, 2026 (later) — compact variant + shared state, on Flip's
 * word after his phone screenshot: in the mobile top header and the
 * dashboard floating cluster the full toggle wrapped into a mangled
 * stack and painted over the Dashboard's own header. Those mounts
 * now pass `compact`: the button alone, bell icon only — no label,
 * no state sentence — and state reads from color (orange when on,
 * dull slate when not). The desktop mount keeps the full labeled
 * version with the state line. The same screenshot showed two
 * mounts diverged ("on" up top, "not linked yet" in the cluster):
 * each instance used to read once on its own mount and never
 * re-check. All mounts now publish through one shared value below
 * and re-check on window focus, so they cannot sit diverged.
 */

import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import {
  disableRexNotify,
  enableRexNotify,
  getRexNotifyState,
  registerRexNotifyWorker,
  type RexNotifyState,
} from '../lib/rexNotify';
import { useAuth } from '../lib/authContext';

const STATE_LINES: Record<RexNotifyState, string> = {
  unsupported: 'Phone alerts need Chrome on this phone.',
  'not-configured': 'Phone alerts are not set up yet.',
  default: 'Phone alerts are off. Tap to turn them on.',
  denied: 'Alerts are blocked in Chrome site settings.',
  'granted-not-subscribed': 'Alerts allowed, but this phone is not linked yet. Tap to link.',
  on: 'Phone alerts are on for this phone.',
};

// One shared state value for every mount of this toggle. A mount's
// fresh read (on mount, on tap, on window focus) is published here
// and mirrored by all other mounts, so the top bar, the desktop
// header and the dashboard cluster always show the same state.
let sharedNotifyState: RexNotifyState | null = null;
const notifyStateListeners = new Set<(s: RexNotifyState) => void>();

function publishNotifyState(s: RexNotifyState) {
  sharedNotifyState = s;
  notifyStateListeners.forEach((fn) => fn(s));
}

export default function RexNotifyToggle({ compact = false }: { compact?: boolean }) {
  // Live authContext exposes `session` (Session | null), not a bare
  // user — verified against src/lib/authContext.tsx @ PR #18 main.
  const { session } = useAuth();
  const user = session?.user ?? null;
  const [state, setState] = useState<RexNotifyState>(sharedNotifyState ?? 'default');
  const [busy, setBusy] = useState(false);

  // Mirror the shared value: another mount's fresh read updates
  // this mount too.
  useEffect(() => {
    const listener = (s: RexNotifyState) => setState(s);
    notifyStateListeners.add(listener);
    if (sharedNotifyState) setState(sharedNotifyState);
    return () => {
      notifyStateListeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const s = await getRexNotifyState(user?.id ?? null);
      if (!cancelled) publishNotifyState(s);
    };
    (async () => {
      await registerRexNotifyWorker();
      await refresh();
    })();
    // Re-check on focus so a mount can never sit on a stale read
    // (e.g. permission granted in another view since it mounted).
    window.addEventListener('focus', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
    };
  }, [user?.id]);

  const onTap = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      if (state === 'on') {
        await disableRexNotify(user.id);
        publishNotifyState(await getRexNotifyState(user.id));
      } else {
        publishNotifyState(await enableRexNotify(user.id));
      }
    } finally {
      setBusy(false);
    }
  };

  const Icon = state === 'on' ? BellRing : state === 'denied' || state === 'unsupported' ? BellOff : Bell;

  // Compact: the bell alone (Flip, Dec 28, 2026 — "Leave that phone
  // alert to the little bell"). No visible label, no state sentence;
  // color carries the state — orange when on, dull slate when not.
  // The name stays on the button for accessibility.
  if (compact) {
    return (
      <button
        type="button"
        onClick={onTap}
        disabled={busy || !user}
        className={`flex items-center justify-center rounded-lg border px-2.5 py-2 disabled:opacity-50 ${
          state === 'on'
            ? 'border-orange-500/30 bg-orange-500/15 text-orange-50'
            : 'border-slate-700/60 bg-slate-800/40 text-slate-400'
        }`}
        aria-pressed={state === 'on'}
        aria-label="Phone alerts"
        title="Phone alerts"
      >
        <Icon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onTap}
        disabled={busy || !user}
        className="flex items-center gap-2 rounded-lg border border-orange-500/30 bg-orange-500/15 px-3 py-2 text-sm text-orange-50 disabled:opacity-50"
        aria-pressed={state === 'on'}
      >
        <Icon className="h-4 w-4" />
        Phone alerts
      </button>
      <span className="text-xs text-slate-400">{STATE_LINES[state]}</span>
    </div>
  );
}
