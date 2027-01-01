import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { REX_FACE_COLORS, REX_FACE_LABELS, type RexFaceState } from '../lib/rexFace';

// ── Rex's face (Dec 28, 2026; animated Jan 1, 2027) ───────────────────
// Flip's build: expressions on Rex's face while they speak, "according
// to the colors that we had coordinated" (Hub, Dec 28, 2026, 2:18 PM).
// Per the Dec 20/27 face standard the docked phone IS the face: a
// simple expressive face on the Rex app background color, expressions
// drawn in the Rex app paw color (orange #f97316). No other colors.
//
// Animation pass (Flip, Jan 1, 2027): "feel alive and sophisticated…
// with emotions and full animation." One requestAnimationFrame loop per
// face drives, by writing SVG attributes directly (no React re-render
// per frame):
//   • natural, randomized blinking, with an occasional double blink;
//   • eye movement: slow idle drift, quick glances, and eyes that look
//     down toward the chat/input while Flip is typing;
//   • idle breathing: a gentle scale of the face and a soft pulsing
//     glow on the rounded-square outline;
//   • a mouth synced to speech while Rex talks — speechSynthesis gives
//     no audio amplitude, so the mouth follows a syllable-rate rhythm
//     (~4.5 syllables a second) and cycles through varied mouth shapes;
//   • eyebrows/lids and mouth shapes for each expression, with smooth
//     transitions between expressions.
// Expressions come from real app state (see RexExpression below).
// prefers-reduced-motion: no loop at all — the expression is drawn
// still, and only changes when the app state changes.
// The loop pauses while the page is hidden. The SVG never handles
// pointer events of its own, so taps behave exactly as before.

const { background, stroke, soft } = REX_FACE_COLORS;

export type RexExpression =
  | 'neutral'
  | 'listening'
  | 'thinking'
  | 'talking'
  | 'surprised'
  | 'sleepy'
  | 'concerned';

export const REX_EXPRESSION_LABELS: Record<RexExpression, string> = {
  neutral: 'Rex is here',
  listening: 'Rex is listening',
  thinking: 'Rex is thinking',
  talking: 'Rex is speaking',
  surprised: 'Rex noticed something new',
  sleepy: 'Rex is resting',
  concerned: 'Rex is concerned',
};

interface Pose {
  /** Eye half-height (openness), SVG units. */
  eyeRy: number;
  /** Brow lift, positive = up. */
  browLift: number;
  /** Brow tilt: positive = inner ends up (worried), negative = inner ends down (stern). */
  browTilt: number;
  /** Brow asymmetry for thinking (one brow raised). */
  browSkew: number;
  /** Mouth half-width. */
  mouthW: number;
  /** Mouth smile: positive = smile, negative = frown. */
  smile: number;
  /** Mouth openness 0..1. */
  open: number;
  /** Resting gaze offset. */
  gazeX: number;
  gazeY: number;
  /** Upper-lid droop 0..1 (sleepy). */
  droop: number;
}

const POSES: Record<RexExpression, Pose> = {
  neutral:   { eyeRy: 6.5, browLift: 0,   browTilt: 0,    browSkew: 0, mouthW: 19, smile: 6.5,  open: 0,    gazeX: 0,  gazeY: 0,    droop: 0 },
  listening: { eyeRy: 7.8, browLift: 2.2, browTilt: -0.4, browSkew: 0, mouthW: 22, smile: 9.5,  open: 0,    gazeX: 0,  gazeY: 0.5,  droop: 0 },
  thinking:  { eyeRy: 6.2, browLift: 0.6, browTilt: 0,    browSkew: 3, mouthW: 13, smile: 1.2,  open: 0,    gazeX: 3,  gazeY: -4,   droop: 0 },
  talking:   { eyeRy: 6.8, browLift: 0.8, browTilt: 0,    browSkew: 0, mouthW: 12, smile: 2,    open: 0.45, gazeX: 0,  gazeY: 0,    droop: 0 },
  surprised: { eyeRy: 9,   browLift: 4.5, browTilt: 0,    browSkew: 0, mouthW: 6,  smile: 0,    open: 0.9,  gazeX: 0,  gazeY: 0,    droop: 0 },
  sleepy:    { eyeRy: 3.2, browLift: -1,  browTilt: 0.6,  browSkew: 0, mouthW: 12, smile: 2,    open: 0,    gazeX: 0,  gazeY: 1.5,  droop: 0.45 },
  concerned: { eyeRy: 6,   browLift: 0.8, browTilt: 3.2,  browSkew: 0, mouthW: 15, smile: -5.5, open: 0,    gazeX: 0,  gazeY: 1.5,  droop: 0.12 },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function mouthPath(w: number, smile: number, open: number): string {
  const cx = 60;
  const cy = 83;
  if (open < 0.04) {
    const y = cy - smile * 0.25;
    return `M ${(cx - w).toFixed(2)} ${y.toFixed(2)} Q ${cx} ${(y + smile).toFixed(2)} ${(cx + w).toFixed(2)} ${y.toFixed(2)}`;
  }
  const h = 2 + open * 9;
  const top = cy - h * 0.45 - smile * 0.15;
  const bottom = cy + h * 0.55 + Math.max(0, smile) * 0.2;
  const corner = cy - smile * 0.3;
  return (
    `M ${(cx - w).toFixed(2)} ${corner.toFixed(2)} ` +
    `Q ${cx} ${(top - h * 0.35).toFixed(2)} ${(cx + w).toFixed(2)} ${corner.toFixed(2)} ` +
    `Q ${cx} ${(bottom + h * 0.35).toFixed(2)} ${(cx - w).toFixed(2)} ${corner.toFixed(2)} Z`
  );
}

function browPath(side: 'l' | 'r', lift: number, tilt: number, skew: number): string {
  // Left brow spans x 32..52, right brow 68..88. tilt > 0 raises inner ends.
  const y = 38 - lift;
  const extra = side === 'l' ? skew : 0;
  const outerY = y + tilt * 0.5 - extra;
  const innerY = y - tilt * 0.5 - extra;
  return side === 'l'
    ? `M 32 ${outerY.toFixed(2)} Q 42 ${(y - 3 - extra).toFixed(2)} 52 ${innerY.toFixed(2)}`
    : `M 68 ${innerY.toFixed(2)} Q 78 ${(y - 3).toFixed(2)} 88 ${outerY.toFixed(2)}`;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

function FaceSvg({
  expression,
  attentive,
  size,
  fluid = false,
}: {
  expression: RexExpression;
  attentive: boolean;
  size?: number;
  fluid?: boolean;
}) {
  const reduced = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const breathRef = useRef<SVGGElement | null>(null);
  const outlineRef = useRef<SVGRectElement | null>(null);
  const glowRef = useRef<SVGRectElement | null>(null);
  const eyesRef = useRef<SVGGElement | null>(null);
  const eyeLRef = useRef<SVGEllipseElement | null>(null);
  const eyeRRef = useRef<SVGEllipseElement | null>(null);
  const lidLRef = useRef<SVGRectElement | null>(null);
  const lidRRef = useRef<SVGRectElement | null>(null);
  const browLRef = useRef<SVGPathElement | null>(null);
  const browRRef = useRef<SVGPathElement | null>(null);
  const mouthRef = useRef<SVGPathElement | null>(null);
  const dotsRef = useRef<SVGGElement | null>(null);

  const exprRef = useRef(expression);
  exprRef.current = expression;
  const attentiveRef = useRef(attentive);
  attentiveRef.current = attentive;

  // Draw a still pose (first paint, reduced motion, expression change under reduced motion).
  const drawStill = (e: RexExpression) => {
    const p = POSES[e];
    eyeLRef.current?.setAttribute('ry', String(p.eyeRy));
    eyeRRef.current?.setAttribute('ry', String(p.eyeRy));
    eyesRef.current?.setAttribute('transform', `translate(${p.gazeX} ${p.gazeY})`);
    browLRef.current?.setAttribute('d', browPath('l', p.browLift, p.browTilt, p.browSkew));
    browRRef.current?.setAttribute('d', browPath('r', p.browLift, p.browTilt, p.browSkew));
    const m = mouthRef.current;
    if (m) {
      m.setAttribute('d', mouthPath(p.mouthW, p.smile, p.open));
      m.setAttribute('fill', p.open > 0.04 ? stroke : 'none');
    }
    dotsRef.current?.setAttribute('opacity', e === 'thinking' ? '1' : '0');
  };

  useEffect(() => {
    if (reduced) {
      drawStill(exprRef.current);
      breathRef.current?.removeAttribute('transform');
      return;
    }
    let raf = 0;
    let last = performance.now();
    const start = last;
    const pose: Pose = { ...POSES[exprRef.current] };
    let shown: RexExpression = exprRef.current;

    // Blink schedule.
    let nextBlink = start + 1200 + Math.random() * 3000;
    let blinkStart = -1;
    let blinkQueue = 0; // extra blinks pending (double blink)
    const BLINK_MS = 170;

    // Gaze.
    let gazeX = 0;
    let gazeY = 0;
    let gazeTX = 0;
    let gazeTY = 0;
    let nextGlance = start + 2500 + Math.random() * 3000;
    let glanceUntil = 0;

    // Talking rhythm.
    let nextSyllable = 0;
    let sylOpen = 0.4;
    let sylW = 12;
    let sylSmile = 2;
    let sylCur = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.visibilityState === 'hidden') { last = now; return; }
      const dt = Math.min(100, now - last);
      last = now;
      const t = (now - start) / 1000;
      const target = exprRef.current;
      shown = target;
      const tp = POSES[target];
      // Smooth transition between expressions (~250 ms time constant).
      const k = 1 - Math.exp(-dt / 220);
      (Object.keys(pose) as (keyof Pose)[]).forEach((key) => {
        pose[key] = lerp(pose[key], tp[key], k);
      });

      // Breathing: ~4.6 s cycle, gentle.
      const breath = Math.sin((t / 4.6) * Math.PI * 2);
      const sleepySlow = shown === 'sleepy' ? 0.6 : 1;
      const scale = 1 + breath * 0.012 * sleepySlow;
      const sway = Math.sin((t / 7.3) * Math.PI * 2) * 0.35;
      breathRef.current?.setAttribute(
        'transform',
        `translate(60 62) scale(${scale.toFixed(4)}) rotate(${sway.toFixed(3)}) translate(-60 -62)`,
      );
      const glow = 0.5 + 0.5 * breath;
      glowRef.current?.setAttribute('stroke-opacity', (0.08 + glow * 0.22).toFixed(3));
      glowRef.current?.setAttribute('stroke-width', (4 + glow * 3).toFixed(2));
      outlineRef.current?.setAttribute('stroke-opacity', (0.45 + glow * 0.35).toFixed(3));

      // Blink.
      let blink = 0;
      if (blinkStart < 0 && now >= nextBlink) {
        blinkStart = now;
        blinkQueue = Math.random() < 0.22 ? 1 : 0;
      }
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / BLINK_MS;
        if (p >= 1) {
          blinkStart = -1;
          if (blinkQueue > 0) {
            blinkQueue--;
            blinkStart = now + 90;
          } else {
            const base = shown === 'sleepy' ? 4200 : shown === 'listening' ? 3600 : 2400;
            nextBlink = now + base + Math.random() * 3800;
          }
        } else {
          blink = Math.sin(Math.PI * clamp(p, 0, 1));
        }
      }
      if (blinkStart > now) blink = 0;

      // Gaze: drift + glances + typing attention.
      if (attentiveRef.current) {
        gazeTX = Math.sin(t * 1.3) * 0.8;
        gazeTY = 4.2;
      } else if (shown === 'thinking') {
        gazeTX = tp.gazeX + Math.sin(t * 0.7) * 1.2;
        gazeTY = tp.gazeY;
      } else {
        if (now >= nextGlance) {
          if (glanceUntil === 0) {
            gazeTX = (Math.random() - 0.5) * 7;
            gazeTY = (Math.random() - 0.5) * 3.5 + tp.gazeY;
            glanceUntil = now + 500 + Math.random() * 900;
          } else if (now >= glanceUntil) {
            glanceUntil = 0;
            gazeTX = tp.gazeX;
            gazeTY = tp.gazeY;
            nextGlance = now + 2200 + Math.random() * 4200;
          }
        }
        if (glanceUntil === 0) {
          gazeTX = tp.gazeX + Math.sin(t * 0.45) * 1.1;
          gazeTY = tp.gazeY + Math.sin(t * 0.31) * 0.6;
        }
      }
      const gk = 1 - Math.exp(-dt / (glanceUntil ? 70 : 260));
      gazeX = lerp(gazeX, gazeTX, gk);
      gazeY = lerp(gazeY, gazeTY, gk);
      eyesRef.current?.setAttribute('transform', `translate(${gazeX.toFixed(2)} ${gazeY.toFixed(2)})`);

      const openFactor = 1 - pose.droop * 0.5;
      const ry = Math.max(0.6, pose.eyeRy * openFactor * (1 - blink * 0.92));
      eyeLRef.current?.setAttribute('ry', ry.toFixed(2));
      eyeRRef.current?.setAttribute('ry', ry.toFixed(2));

      // Sleepy lids: background-colored covers over the top of each eye.
      const lidDrop = pose.droop;
      [[lidLRef, 42], [lidRRef, 78]].forEach(([ref, cx]) => {
        const lid = (ref as typeof lidLRef).current;
        if (!lid) return;
        if (lidDrop < 0.02) { lid.setAttribute('opacity', '0'); return; }
        lid.setAttribute('opacity', '1');
        const eyeTop = (shown === 'thinking' ? 46 : 52) - pose.eyeRy;
        lid.setAttribute('x', String((cx as number) - 8));
        lid.setAttribute('y', String(eyeTop - 4 + gazeY * 0));
        lid.setAttribute('height', String(4 + lidDrop * (pose.eyeRy * 1.3)));
      });

      browLRef.current?.setAttribute('d', browPath('l', pose.browLift, pose.browTilt, pose.browSkew));
      browRRef.current?.setAttribute('d', browPath('r', pose.browLift, pose.browTilt, pose.browSkew));

      // Mouth.
      let mw = pose.mouthW;
      let ms = pose.smile;
      let mo = pose.open;
      if (shown === 'talking') {
        if (now >= nextSyllable) {
          // New syllable every ~180–260 ms (about 4–5 per second).
          nextSyllable = now + 180 + Math.random() * 80;
          const shape = Math.floor(Math.random() * 5);
          if (shape === 0) { sylOpen = 0.08; sylW = 15; sylSmile = 3; }       // nearly closed
          else if (shape === 1) { sylOpen = 0.95; sylW = 9; sylSmile = 0; }   // round "oh"
          else if (shape === 2) { sylOpen = 0.7; sylW = 16; sylSmile = 4; }   // wide "ee"
          else if (shape === 3) { sylOpen = 0.5; sylW = 12; sylSmile = 1; }   // mid
          else { sylOpen = 0.3; sylW = 14; sylSmile = 5; }                    // slight smile
          if (Math.random() < 0.12) sylOpen = 0.02;                           // brief lip closure
        }
        sylCur = lerp(sylCur, sylOpen, 1 - Math.exp(-dt / 45));
        mw = lerp(mw, sylW, 0.8);
        ms = lerp(ms, sylSmile, 0.8);
        mo = sylCur;
      } else if (shown === 'sleepy') {
        mo = 0.12 + 0.08 * breath; // slow sleepy breaths through the mouth
      }
      const m = mouthRef.current;
      if (m) {
        m.setAttribute('d', mouthPath(mw, ms, mo));
        const filled = mo > 0.04;
        m.setAttribute('fill', filled ? stroke : 'none');
        m.setAttribute('stroke', filled ? 'none' : stroke);
      }
      dotsRef.current?.setAttribute('opacity', shown === 'thinking' ? '1' : '0');
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  useEffect(() => {
    if (reduced) drawStill(expression);
  }, [expression, reduced]);

  const label = REX_EXPRESSION_LABELS[expression];
  const p0 = POSES[expression];
  return (
    <svg
      ref={svgRef}
      {...(fluid
        ? {
            // Square sized from the box it sits in. A percentage height
            // plus aspect-ratio stopped holding once the SVG had a <g>
            // transform child, and the face stretched to the full column.
            className: 'max-h-full max-w-full',
            style: { width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' },
          }
        : { width: size, height: size, className: 'shrink-0' })}
      viewBox="0 0 120 120"
      role="img"
      aria-label={label}
      data-rex-expression={expression}
    >
      <g ref={breathRef}>
        {/* Soft glow behind the outline; pulses with the breath. */}
        <rect ref={glowRef} x="3" y="3" width="114" height="114" rx="26" fill="none" stroke={soft} strokeWidth="5" strokeOpacity="0.18" />
        <rect ref={outlineRef} x="3" y="3" width="114" height="114" rx="26" fill={background} stroke={stroke} strokeWidth="2.5" strokeOpacity="0.55" />
        {expression === 'listening' && (
          <circle cx="60" cy="60" r="52" fill="none" stroke={soft} strokeWidth="2" opacity="0">
            {!reduced && <animate attributeName="opacity" values="0;0.7;0" dur="1.8s" repeatCount="indefinite" />}
            {!reduced && <animate attributeName="r" values="46;54;46" dur="1.8s" repeatCount="indefinite" />}
          </circle>
        )}
        <g stroke={soft} strokeWidth="3" strokeLinecap="round" fill="none">
          <path ref={browLRef} d={browPath('l', p0.browLift, p0.browTilt, p0.browSkew)} />
          <path ref={browRRef} d={browPath('r', p0.browLift, p0.browTilt, p0.browSkew)} />
        </g>
        <g ref={eyesRef}>
          <ellipse ref={eyeLRef} cx="42" cy="52" rx="5.5" ry={p0.eyeRy} fill={stroke} />
          <ellipse ref={eyeRRef} cx="78" cy="52" rx="5.5" ry={p0.eyeRy} fill={stroke} />
          <rect ref={lidLRef} x="34" y="42" width="16" height="0" fill={background} opacity="0" />
          <rect ref={lidRRef} x="70" y="42" width="16" height="0" fill={background} opacity="0" />
        </g>
        <path
          ref={mouthRef}
          d={mouthPath(p0.mouthW, p0.smile, p0.open)}
          fill={p0.open > 0.04 ? stroke : 'none'}
          stroke={p0.open > 0.04 ? 'none' : stroke}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <g ref={dotsRef} fill={soft} opacity={expression === 'thinking' ? 1 : 0}>
          {[0, 1, 2].map((i) => (
            <circle key={i} cx="88" cy={26 - i * 0} r="3" opacity="0.25" transform={`translate(${i * 9} ${-i * 3})`}>
              {!reduced && <animate attributeName="opacity" values="0.25;1;0.25" dur="1.2s" begin={`${i * 0.3}s`} repeatCount="indefinite" />}
            </circle>
          ))}
        </g>
      </g>
    </svg>
  );
}

/**
 * Picks the expression from real app signals. Priority:
 * concerned (error) > talking > surprised > listening > thinking >
 * sleepy (long idle) > neutral.
 */
export function rexExpression(opts: {
  state: RexFaceState;
  concerned?: boolean;
  surprised?: boolean;
  sleepy?: boolean;
}): RexExpression {
  if (opts.concerned) return 'concerned';
  if (opts.state === 'speaking') return 'talking';
  if (opts.surprised) return 'surprised';
  if (opts.state === 'listening') return 'listening';
  if (opts.state === 'thinking') return 'thinking';
  if (opts.sleepy) return 'sleepy';
  return 'neutral';
}


// ── Open-mic emblem (expanded view only) ─────────────────────────────
// Reads at a glance: MIC OPEN with a live pulsing dot while the mic is
// open, MIC CLOSED while it is not. Tapping it calls the Hub's own
// toggleOpenMic; the click is stopped from bubbling so it never also
// closes the expanded face.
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
  concerned = false,
  surpriseKey,
  attentive = false,
}: {
  state: RexFaceState;
  size?: number;
  large?: boolean;
  micOpen?: boolean;
  onToggleMic?: () => void;
  /** Tap on the face itself (the Hub closes the expanded view). */
  onPress?: () => void;
  /** An error is showing (send failed, Rex couldn't answer). */
  concerned?: boolean;
  /** Changes whenever a new incoming message or link card arrives; triggers a brief surprised look. */
  surpriseKey?: string | null;
  /** Flip is typing in the chat box: eyes look down toward the input. */
  attentive?: boolean;
}) {
  const [surprised, setSurprised] = useState(false);
  const seenRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (surpriseKey === undefined) return;
    if (seenRef.current === undefined) { seenRef.current = surpriseKey; return; }
    if (surpriseKey === seenRef.current) return;
    seenRef.current = surpriseKey;
    if (!surpriseKey) return;
    setSurprised(true);
    const timer = window.setTimeout(() => setSurprised(false), 2200);
    return () => window.clearTimeout(timer);
  }, [surpriseKey]);

  // Sleepy after a few minutes with nothing happening.
  const [sleepy, setSleepy] = useState(false);
  useEffect(() => {
    const SLEEPY_MS = 3 * 60 * 1000;
    let timer = 0;
    const active = state !== 'idle' || attentive || surprised;
    if (active) {
      setSleepy(false);
      return;
    }
    timer = window.setTimeout(() => setSleepy(true), SLEEPY_MS);
    return () => window.clearTimeout(timer);
  }, [state, attentive, surprised, surpriseKey]);

  const expression = rexExpression({ state, concerned, surprised, sleepy });
  const label = expression === 'neutral' || expression === 'listening' || expression === 'thinking' || expression === 'talking'
    ? REX_FACE_LABELS[state]
    : REX_EXPRESSION_LABELS[expression];

  if (large) {
    return (
      <div
        className={`flex h-full min-h-0 w-full flex-col items-center overflow-hidden px-4 py-2 ${onPress ? 'cursor-pointer' : ''}`}
        onClick={onPress}
      >
        <div className="flex min-h-0 w-full flex-1 items-center justify-center" style={{ containerType: 'size' }}>
          <FaceSvg expression={expression} attentive={attentive} fluid />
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
      <FaceSvg expression={expression} attentive={attentive} size={size} />
      <div className="min-w-0">
        <p className="text-sm font-bold" style={{ color: soft }}>Rex</p>
        <p className="text-xs text-slate-400" aria-live="polite">{label}</p>
      </div>
    </div>
  );
}
