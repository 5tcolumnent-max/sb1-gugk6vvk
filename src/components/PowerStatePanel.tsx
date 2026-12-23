import { useCallback, useEffect, useState } from 'react';
import {
  Fingerprint,
  Power,
  PowerOff,
  AlertOctagon,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import {
  REX_POWER_STATES,
  resolveDisplayedPowerState,
  fetchFingerprintEvents,
  type FingerprintEvent,
  type RexPowerState,
} from '../lib/powerState';

// Prototype One — power state + fingerprint event log.
// Brain-Start Integration Spec (Dec 21, 2026), Section 4. Additive panel:
// it renders below the Prototype One design record in the Robotics section
// and changes nothing else on the dashboard.
//
// The displayed state comes from the body brain's own report. Until the
// body reports in, Rex is shown Off — the app never presents Rex as Active
// unless the body itself is in State 2 (fingerprint-activated). See
// src/lib/powerState.ts for the state machine and the display rule.
export default function PowerStatePanel({
  bodyState,
}: {
  bodyState?: RexPowerState | null;
}) {
  const { session } = useAuth();
  const displayed = resolveDisplayedPowerState(bodyState ?? null);
  const [events, setEvents] = useState<FingerprintEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setEvents(await fetchFingerprintEvents(25));
    setLoading(false);
  }, [session]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const stateStyles: Record<
    RexPowerState,
    { chip: string; dot: string }
  > = {
    off: {
      chip: 'text-slate-300 bg-slate-400/10 border-slate-400/30',
      dot: 'bg-slate-400',
    },
    'powered-inert': {
      chip: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
      dot: 'bg-amber-400',
    },
    active: {
      chip: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
      dot: 'bg-emerald-400',
    },
  };

  const kindIcon = (kind: FingerprintEvent['kind']) => {
    switch (kind) {
      case 'activation':
        return <Fingerprint className="w-3.5 h-3.5 text-emerald-400" />;
      case 'power-down':
        return <PowerOff className="w-3.5 h-3.5 text-slate-400" />;
      case 'emergency-shutdown':
        return <AlertOctagon className="w-3.5 h-3.5 text-red-400" />;
    }
  };

  return (
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Power className="w-[18px] h-[18px] text-sky-300" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white leading-tight">
            Prototype One — Power State
          </p>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
            One owner, one fingerprint, two doors — the app sign-in and the
            R307 module on the body.
          </p>
        </div>
        <span
          className={`ml-auto flex items-center gap-1.5 text-[10px] font-semibold border rounded-full px-2.5 py-1 ${stateStyles[displayed].chip}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${stateStyles[displayed].dot}`}
          />
          {REX_POWER_STATES[displayed].label}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        {(Object.keys(REX_POWER_STATES) as RexPowerState[]).map((key) => {
          const info = REX_POWER_STATES[key];
          const isCurrent = key === displayed;
          return (
            <div
              key={key}
              className={`bg-slate-900/40 border rounded-lg p-3.5 ${
                isCurrent ? 'border-sky-500/40' : 'border-slate-800/60'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <p className="text-xs font-bold text-slate-200">
                  State {info.index} — {info.label}
                </p>
                {isCurrent && (
                  <p className="text-[10px] font-medium text-sky-400">
                    Current
                  </p>
                )}
              </div>
              <p className="mt-2 text-[11px] leading-snug text-slate-400">
                {info.description}
              </p>
            </div>
          );
        })}
      </div>

      {bodyState == null && (
        <p className="text-[10px] text-slate-600 mt-3">
          No body report yet — Rex is shown Off until the body brain reports
          its state. The app never shows Active on its own word.
        </p>
      )}

      <div className="mt-5">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold text-slate-200">
            Fingerprint events
          </p>
          <button
            onClick={loadEvents}
            className="p-1 rounded-md border border-slate-700/40 text-slate-500 hover:text-slate-300 transition-all"
            aria-label="Refresh fingerprint events"
          >
            <RefreshCw
              className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
        {events.length === 0 ? (
          <p className="text-[11px] text-slate-500 mt-2">
            No fingerprint events recorded yet. Activations, fingerprint
            power-downs, and emergency shutdowns land here with timestamps
            when the body brain comes online.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {events.map((event) => (
              <li
                key={event.id}
                className="flex items-start gap-2 bg-slate-900/40 border border-slate-800/60 rounded-lg px-3 py-2"
              >
                {kindIcon(event.kind)}
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-300 leading-snug">
                    {event.detail}
                  </p>
                  <p className="text-[10px] text-slate-600 tabular-nums">
                    {new Date(event.timestamp).toLocaleString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-[10px] text-slate-600 mt-4">
        Power model and event log per the Brain-Start Integration Spec
        (Dec 21, 2026). The body brain is the source of truth for its own
        state; this panel only reflects it.
      </p>
    </div>
  );
}
