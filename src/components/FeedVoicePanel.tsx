import {
  Antenna,
  Ear,
  Brain,
  Volume2,
  CheckCircle2,
  HelpCircle,
  Wrench,
} from 'lucide-react';
import {
  REX_FEED_STATES,
  resolveDisplayedFeedState,
  type RexFeedReport,
  type RexFeedState,
} from '../lib/feedState';
import {
  resolveVoiceChainDisplay,
  type VoiceChainReport,
  type VoicePartStatus,
  type VoiceSegmentId,
} from '../lib/voiceChain';

// Prototype One — feed state (offline mode) + voice chain status.
// Brain-Start Integration Spec addendum (Dec 22, 2026). Additive panel: it
// renders below the Power State panel in the Robotics section and changes
// nothing else on the dashboard.
//
// Two honest defaults govern this panel, same as the power panel above it:
//   - Feed shows No Feed until a bridge reports a feed state — and an
//     offline phone-feed shows only when the bridge also reports the owner
//     logged into the Rex app on that phone (Flip, Dec 22, 2026).
//   - Every voice segment shows Unverified until a Hub two-way audio test
//     report verifies it. The Hub test is the proof gate; nothing here
//     renders as "working" on the app's own word.
// Feed state never touches power state: no feed, of any kind, can set Rex
// Active. Only the body's R307 fingerprint match does that.
export default function FeedVoicePanel({
  feedReport,
  voiceReport,
}: {
  feedReport?: RexFeedReport | null;
  voiceReport?: VoiceChainReport | null;
}) {
  const feed = resolveDisplayedFeedState(feedReport ?? null);
  const voice = resolveVoiceChainDisplay(voiceReport ?? null);

  const feedStyles: Record<RexFeedState, { chip: string; dot: string }> = {
    online: {
      chip: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
      dot: 'bg-emerald-400',
    },
    'offline-phone-fed': {
      chip: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
      dot: 'bg-amber-400',
    },
    'no-feed': {
      chip: 'text-slate-300 bg-slate-400/10 border-slate-400/30',
      dot: 'bg-slate-400',
    },
  };

  const statusStyles: Record<
    VoicePartStatus,
    { chip: string; label: string }
  > = {
    unverified: {
      chip: 'text-slate-300 bg-slate-400/10 border-slate-400/30',
      label: 'Unverified',
    },
    verified: {
      chip: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
      label: 'Verified',
    },
    fault: {
      chip: 'text-red-300 bg-red-400/10 border-red-400/30',
      label: 'Fault on record',
    },
  };

  const statusIcon = (status: VoicePartStatus) => {
    switch (status) {
      case 'verified':
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
      case 'fault':
        return <Wrench className="w-3.5 h-3.5 text-red-400" />;
      default:
        return <HelpCircle className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  const segmentIcon = (id: VoiceSegmentId) => {
    switch (id) {
      case 'hearing':
        return <Ear className="w-4 h-4 text-sky-300" />;
      case 'thinking':
        return <Brain className="w-4 h-4 text-sky-300" />;
      case 'speaking':
        return <Volume2 className="w-4 h-4 text-sky-300" />;
    }
  };

  return (
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Antenna className="w-[18px] h-[18px] text-sky-300" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white leading-tight">
            Prototype One — Feed &amp; Voice
          </p>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
            Offline, Rex mimics through the phone — he only goes through
            what the owner feeds him through it.
          </p>
        </div>
        <span
          className={`ml-auto flex items-center gap-1.5 text-[10px] font-semibold border rounded-full px-2.5 py-1 ${feedStyles[feed].chip}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${feedStyles[feed].dot}`}
          />
          {REX_FEED_STATES[feed].label}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        {(Object.keys(REX_FEED_STATES) as RexFeedState[]).map((key) => {
          const info = REX_FEED_STATES[key];
          const isCurrent = key === feed;
          return (
            <div
              key={key}
              className={`bg-slate-900/40 border rounded-lg p-3.5 ${
                isCurrent ? 'border-sky-500/40' : 'border-slate-800/60'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <p className="text-xs font-bold text-slate-200">{info.label}</p>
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

      {feedReport == null && (
        <p className="text-[10px] text-slate-600 mt-3">
          No feed report yet — Rex is shown with No Feed until a bridge
          reports otherwise. A feed never activates Rex; only the
          fingerprint on the body does.
        </p>
      )}

      <div className="mt-5">
        <p className="text-xs font-bold text-slate-200">Voice chain</p>
        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
          Rex speaks through the AI and hears Flip through it. Every leg is
          Unverified until the Hub two-way audio test proves it end to end.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
          {voice.map((segment) => (
            <div
              key={segment.id}
              className="bg-slate-900/40 border border-slate-800/60 rounded-lg p-3.5"
            >
              <div className="flex items-center gap-2 flex-wrap">
                {segmentIcon(segment.id)}
                <p className="text-xs font-bold text-slate-200">
                  {segment.label}
                </p>
                <span
                  className={`ml-auto flex items-center gap-1.5 text-[10px] font-semibold border rounded-full px-2.5 py-1 ${statusStyles[segment.status].chip}`}
                >
                  {statusStyles[segment.status].label}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-slate-400">
                {segment.description}
              </p>
              <ul className="mt-3 space-y-2">
                {segment.parts.map((part) => (
                  <li key={part.name} className="flex items-start gap-2">
                    {statusIcon(part.status)}
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-300 leading-snug">
                        {part.name}
                        {part.registerItem != null && (
                          <span className="text-slate-500">
                            {' '}
                            · item {part.registerItem}
                          </span>
                        )}
                        {part.registerNote && (
                          <span className="text-slate-500">
                            {' '}
                            · {part.registerNote}
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 leading-snug">
                        {part.role}
                      </p>
                      {part.knownFault && part.status === 'fault' && (
                        <p className="text-[10px] text-red-300/90 leading-snug mt-0.5">
                          {part.knownFault}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <p className="text-[10px] text-slate-600 mt-4">
        Offline mode and voice chain per the Brain-Start Integration Spec
        addendum (Dec 22, 2026). Statuses reflect bridge and Hub test
        reports only — this panel proves nothing on its own.
      </p>
    </div>
  );
}
