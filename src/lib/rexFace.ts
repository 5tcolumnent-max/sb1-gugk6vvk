// ── Rex face expressions — pure state model (Dec 28, 2026) ─────────────
// Flip's build order (Hub, Dec 28, 2026, 1:06 PM ET, promoted to an
// authorized build at 2:18 PM ET): "I would like to see Expressions
// when me and you speak so I can know what you're doing" — build his
// expressions "according to the colors that we had coordinated."
//
// The coordinated colors (Dec 20/27 face standard): the docked phone IS
// Rex's face — a simple expressive face on the Rex app background
// color, with the smile/expressions drawn in the Rex app paw color.
// The paw color is orange #f97316 (public/assets/rex-paw.svg, recolored
// green→orange Dec 27, 2026); the app background the Hub panel sits on
// is slate-900 #0f172a. Those two, plus the paw's own lighter orange
// #fdba74 (already Rex's speaking-glow color in LunaHubModal), are the
// ONLY colors the face uses.
//
// Every state is driven by a REAL Hub signal — nothing is simulated:
//   speaking  — a Rex utterance is actually playing: the Hub's
//               activeSpeaker (set from the speechSynthesis utterance's
//               real start event, cleared on its end/error) is 'Rex'.
//   listening — Flip's microphone recognition is live (the Hub's
//               `listening` state), or another lane is actually
//               speaking and Rex is hearing it (activeSpeaker is
//               someone else).
//   thinking  — Flip's latest line was addressed to Rex and no Rex
//               line has landed after it yet: a reply is genuinely
//               pending on the bridge.
//   idle      — none of the above: Rex is present, face at rest.
// Priority is speaking > listening > thinking > idle: what Rex is
// doing out loud beats what he is waiting on.

export type RexFaceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface RexFaceSignals {
  /** Lane whose utterance is playing right now (Hub activeSpeaker). */
  activeSpeaker: string | null;
  /** Flip's mic recognition is live (Hub `listening`). */
  micListening: boolean;
  /** Flip's latest line went to Rex and Rex has not answered yet. */
  awaitingRexReply: boolean;
}

export function rexFaceState(signals: RexFaceSignals): RexFaceState {
  if (signals.activeSpeaker === 'Rex') return 'speaking';
  if (signals.micListening || signals.activeSpeaker !== null) return 'listening';
  if (signals.awaitingRexReply) return 'thinking';
  return 'idle';
}

export interface RexFaceMessage {
  speaker: string;
  to?: string;
}

/**
 * True while a reply from Rex is genuinely pending: the most recent
 * Flip line in the conversation was addressed to Rex and no Rex line
 * has arrived after it. Flip lines addressed to other lanes, and any
 * Rex line after Flip's, both clear it.
 */
export function awaitingRexReply(messages: RexFaceMessage[]): boolean {
  let lastFlipToRex = -1;
  let lastRexLine = -1;
  let lastFlipLine = -1;
  messages.forEach((msg, i) => {
    if (msg.speaker === 'Rex') lastRexLine = i;
    if (msg.speaker === 'Flip') {
      lastFlipLine = i;
      if (msg.to === 'Rex') lastFlipToRex = i;
    }
  });
  return lastFlipToRex >= 0 && lastFlipToRex === lastFlipLine && lastRexLine < lastFlipToRex;
}

/** The coordinated face colors — the only colors RexFace draws with. */
export const REX_FACE_COLORS = {
  /** Rex app background (the Hub panel's slate-900). */
  background: '#0f172a',
  /** Rex app paw orange (rex-paw.svg fill, Dec 27 ruling). */
  stroke: '#f97316',
  /** Lighter paw orange — Rex's speaking glow in the Hub. */
  soft: '#fdba74',
} as const;

/** Plain words under the face, so the state reads even at a glance. */
export const REX_FACE_LABELS: Record<RexFaceState, string> = {
  idle: 'Rex is here',
  listening: 'Rex is listening',
  thinking: 'Rex is thinking',
  speaking: 'Rex is speaking',
};
