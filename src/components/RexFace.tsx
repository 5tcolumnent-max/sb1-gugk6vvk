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

export default function RexFace({ state, size = 76 }: { state: RexFaceState; size?: number }) {
  const label = REX_FACE_LABELS[state];
  return (
    <div className="flex items-center gap-3" title={label}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        role="img"
        aria-label={label}
        className="shrink-0"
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
      <div className="min-w-0">
        <p className="text-sm font-bold" style={{ color: soft }}>Rex</p>
        <p className="text-xs text-slate-400" aria-live="polite">{label}</p>
      </div>
    </div>
  );
}
