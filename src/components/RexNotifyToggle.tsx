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

export default function RexNotifyToggle() {
  // Live authContext exposes `session` (Session | null), not a bare
  // user — verified against src/lib/authContext.tsx @ PR #18 main.
  const { session } = useAuth();
  const user = session?.user ?? null;
  const [state, setState] = useState<RexNotifyState>('default');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await registerRexNotifyWorker();
      const s = await getRexNotifyState(user?.id ?? null);
      if (!cancelled) setState(s);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const onTap = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      if (state === 'on') {
        await disableRexNotify(user.id);
        setState(await getRexNotifyState(user.id));
      } else {
        setState(await enableRexNotify(user.id));
      }
    } finally {
      setBusy(false);
    }
  };

  const Icon = state === 'on' ? BellRing : state === 'denied' || state === 'unsupported' ? BellOff : Bell;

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
