import { Mic, MicOff } from 'lucide-react';
import { REX_FACE_COLORS, REX_FACE_LABELS, type RexFaceState } from '../lib/rexFace';

// ── Rex's face (Dec 28, 2026) ──────────────────────────────────────────
// Flip's build: expressions on Rex's face while they speak, "according
// to the colors that we had coordinated" (Hub, Dec 28, 2026, 2:18 PM).
// Per the Dec 20/27 face standard the docked phone IS the face: a
// simple expressive face on the Rex app background color, expressions
// drawn in the Rex app paw color (orange #f97316 — see ../lib/rexFace
// for the record and the state model). No other colors are used.
//
// The face is a pure picture of the state it is given — the Hub works
// out the state from real signals (utterance start/end, the live mic,
// a genuinely pending reply) via rexFaceState() in ../lib/rexFace.
// Animations are SMIL inside the SVG so the component needs no timers
// or effects: a slow blink at rest, a talking mouth while speaking,
// three rising dots while thinking, a soft pulse ring while listening.
//
// Full-screen mode (Flip's Hub order, Dec 28, 2026, 2:29–2:30 PM ET:
// "expand to full screen on my device" / "Rex would you expand to a
// full screen on my device for your face expressions"): with `large`,
// the same face renders big and centered, driven by the same state,
// and — when the Hub passes its real open-mic state and toggle — an
// open-mic emblem sits at the bottom of the expanded view. The emblem
// is bound to the Hub's own openMic state and toggleOpenMic handler
// (the exact state the header and group-view toggles use), so what it
// shows IS the mic's state and tapping it changes the real mic — it is
// never a copy that could drift. It is in addition to the Hub's
// existing live indicators (header dot, OPEN MIC LIVE strip), which
// stay exactly as they were.

const { background, stroke, soft } = REX_FACE_COLORS;

function Eyes({ state }: { state: RexFaceState }) {
  // Thinking: eyes glance up. Listening: eyes a touch wider.
  // Speaking/idle: eyes at rest, with a slow blink.
  const cy = state === 'thinking' ? 46 : 52;
  const ry = state === 'listening' ? 8 : 6.5;
  return (
    <g fill={stroke}>
      <ellipse cx="42" cy={cy} rx="5.5" ry={ry}>
        <animate attributeName="ry" values={`${ry};${ry};0.8;${ry};${ry}`} keyTimes="0;0.92;0.95;0.98;1" dur="4.2s" repeatCount="indefinite" />
      </ellipse>
      <ellipse cx="78" cy={cy} rx="5.5" ry={ry}>
        <animate attributeName="ry" values={`${ry};${ry};0.8;${ry};${ry}`} keyTimes="0;0.92;0.95;0.98;1" dur="4.2s" repeatCount="indefinite" />
      </ellipse>
    </g>
  );
}

function Mouth({ state }: { state: RexFaceState }) {
  if (state === 'speaking') {
    // Talking mouth: opens and closes while Rex's line plays.
    return (
      <ellipse cx="60" cy="82" rx="10" ry="4" fill={stroke}>
        <animate attributeName="ry" values="4;8.5;3;7;4" dur="0.9s" repeatCount="indefinite" />
        <animate attributeName="rx" values="10;8;11;9;10" dur="0.9s" repeatCount="indefinite" />
      </ellipse>
    );
  }
  if (state === 'thinking') {
    // Small, slightly crooked mouth — working on it.
    return (
      <path d="M 47 84 Q 60 88 73 81" fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
    );
  }
  if (state === 'listening') {
    // Wider, attentive smile.
    return (
      <path d="M 38 76 Q 60 95 82 76" fill="none" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
    );
  }
  // Idle: the Dec 20 standard's gentle smile.
  return (
    <path d="M 41 78 Q 60 91 79 78" fill="none" stroke={stroke} strokeWidth="4.5" strokeLinecap="round" />
  );
}

function ThinkingDots() {
  return (
    <g fill={soft}>
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={88 + i * 9} cy="26" r="3" opacity="0.25">
          <animate attributeName="opacity" values="0.25;1;0.25" dur="1.2s" begin={`${i * 0.3}s`} repeatCount="indefinite" />
        </circle>
      ))}
    </g>
  );
}

function FaceSvg({ state, size, fluid = false }: { state: RexFaceState; size?: number; fluid?: boolean }) {
  const label = REX_FACE_LABELS[state];
  return (
    <svg
      {...(fluid
        ? {
            // Fit the space the face is actually given (face-card
            // declutter, Jan 1, 2027). Sizing from the viewport
            // (min(76vw, 54dvh)) ignored the controls, caption,
            // FROM REX cards and bottom bars, so on a phone the
            // face overflowed its box and painted over the EYE pill.
            className: 'h-full w-auto max-h-full max-w-full',
            style: { aspectRatio: '1 / 1' },
          }
        : { width: size, height: size, className: 'shrink-0' })}
      viewBox="0 0 120 120"
      role="img"
      aria-label={label}
    >
      <rect x="3" y="3" width="114" height="114" rx="26" fill={background} stroke={stroke} strokeWidth="2.5" strokeOpacity="0.55" />
      {state === 'listening' && (
        <circle cx="60" cy="60" r="52" fill="none" stroke={soft} strokeWidth="2" opacity="0">
          <animate attributeName="opacity" values="0;0.7;0" dur="1.8s" repeatCount="indefinite" />
          <animate attributeName="r" values="46;54;46" dur="1.8s" repeatCount="indefinite" />
        </circle>
      )}
      {state === 'listening' && (
        <g stroke={soft} strokeWidth="3.5" strokeLinecap="round" fill="none">
          <path d="M 30 38 Q 36 30 44 29" />
          <path d="M 90 38 Q 84 30 76 29" />
        </g>
      )}
      <Eyes state={state} />
      <Mouth state={state} />
      {state === 'thinking' && <ThinkingDots />}
      {state === 'speaking' && (
        <g stroke={soft} strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.85">
          <path d="M 95 66 Q 100 76 95 86" />
          <path d="M 25 66 Q 20 76 25 86" />
        </g>
      )}
    </svg>
  );
}

// ── Open-mic emblem (expanded view only) ─────────────────────────────
// Reads at a glance: MIC OPEN with a live pulsing dot while the mic is
// open, MIC CLOSED while it is not — words, not a subtle tint. Tapping
// it calls the Hub's own toggleOpenMic (passed in as onToggle), so the
// mic Flip changes here is the same mic the Hub header controls. The
// click is stopped from bubbling so toggling the mic never also closes
// the expanded face.
export function MicEmblem({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      aria-pressed={open}
      aria-label={open ? 'Open mic is on — tap to turn it off' : 'Open mic is off — tap to turn it on'}
      title={open ? 'Open mic is ON — tap to turn off' : 'Open mic is OFF — tap to turn on'}
      className={`flex min-h-11 items-center gap-2 rounded-full border-2 px-4 py-2.5 text-sm font-bold transition-colors ${open ? 'border-red-400/70 bg-red-500/20 text-red-100' : 'border-orange-500/50 bg-slate-800/80 text-slate-200'}`}
    >
      {open ? (
        <>
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
          </span>
          <Mic className="h-6 w-6 text-red-300" />
          MIC OPEN — tap to close
        </>
      ) : (
        <>
          <MicOff className="h-6 w-6 text-orange-300" />
          MIC CLOSED — tap to open
        </>
      )}
    </button>
  );
}

export default function RexFace({
  state,
  size = 76,
  large = false,
  onPress,
}: {
  state: RexFaceState;
  size?: number;
  /** Full-screen expanded rendering: big centered face, scaled label,
   *  and the open-mic emblem at the bottom when onToggleMic is given. */
  large?: boolean;
  /** The Hub's real open-mic state — display value for the emblem. */
  micOpen?: boolean;
  /** The Hub's real open-mic toggle — the emblem calls exactly this. */
  onToggleMic?: () => void;
  /** Tap on the face itself (the Hub closes the expanded view). */
  onPress?: () => void;
}) {
  const label = REX_FACE_LABELS[state];
  if (large) {
    // Face-card declutter (Jan 1, 2027): the expanded face is only
    // the picture plus the name and status, stacked in normal flow.
    // The mic emblem moved to RexTelemetry so it can share one row
    // with the EYE pill, below the name, instead of sitting under a
    // face that overflowed on top of the eye controls.
    return (
      <div
        className={`flex h-full min-h-0 w-full flex-col items-center overflow-hidden px-4 py-2 ${onPress ? 'cursor-pointer' : ''}`}
        onClick={onPress}
      >
        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
          <FaceSvg state={state} fluid />
        </div>
        <div className="flex-none pt-1 text-center">
          <p className="text-2xl font-bold leading-tight" style={{ color: soft }}>Rex</p>
          <p className="mt-0.5 text-base text-slate-400 sm:text-lg" aria-live="polite">{label}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3" title={label}>
      <FaceSvg state={state} size={size} />
      <div className="min-w-0">
        <p className="text-sm font-bold" style={{ color: soft }}>Rex</p>
        <p className="text-xs text-slate-400" aria-live="polite">{label}</p>
      </div>
    </div>
  );
}
